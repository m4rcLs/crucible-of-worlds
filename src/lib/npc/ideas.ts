import { climates, has, kinds, KINDS, landmarks, noCity, type Kind, type Terrain } from '#lib/engine/catalog.ts';
import {
	alive,
	areaSteps,
	cityAgent,
	cityAt,
	enemiesAt,
	heirs,
	hexesOf,
	livingAvatars,
	marchInfo,
	raceAgent,
	troopsOf,
	type Action,
	type Army,
	type City,
	type Game,
	type Race,
	type SeatId
} from '#lib/engine/index.ts';
import { area, distance, neighbours } from '#lib/engine/hex.ts';
import type { LogEntry } from '#lib/shared.ts';
import { suggest, type NameKind, type Wish } from '#lib/names/index.ts';
import { t } from '#lib/i18n.ts';
import { FLAWS, GIFTS, NATURES, type Deed, type Nature } from './tempers.ts';

/** Something an NPC god could do now, and how well it fits the place and the moment. */
export interface Idea {
	deed: Deed;
	a: Action;
	/** 1 is ordinary. */
	fit: number;
	dir?: number;
}

/** The world through the eyes of one NPC god. Reads only, and draws chance from outside. */
export class Eyes {
	s: Game;
	me: SeatId;
	r: () => number;
	nature: Nature;
	races: Race[];
	/** Peoples it may command. */
	folk: Race[];
	cities: City[];
	armies: Army[];
	/** Peoples that have lately gone to war or made peace, as "a|b", and in which round. */
	lately: Record<'war' | 'peace', Map<string, number>>;
	/** Places it has a bond with. */
	home: number[];
	/** Ordinary land and water to look at first. */
	private land: number[];

	constructor(s: Game, me: SeatId, r: () => number, log: LogEntry[] = []) {
		this.s = s;
		this.me = me;
		this.r = r;
		this.nature = NATURES[s.seats[me].npc!.temper];
		this.races = alive(s.races).filter((x) => x.creators.includes(me));
		this.folk = this.races.filter((x) => !s.settings.need.race || raceAgent(s, me, x.id));
		this.cities = alive(s.cities).filter(
			(c) =>
				c.level > 0 &&
				(c.by === me || this.races.some((x) => x.id === c.race)) &&
				(!s.settings.need.city || cityAgent(s, me, c))
		);
		this.armies = alive(s.armies).filter((m) => m.by === me && this.folk.some((x) => x.id === m.race));
		const when = (type: string) =>
			new Map(
				log
					.filter((x) => x.type === type)
					.flatMap((x) => [
						[`${x.data.ref?.id}|${x.data.to}`, x.round] as const,
						[`${x.data.to}|${x.data.ref?.id}`, x.round] as const
					])
			);
		this.lately = { war: when('war'), peace: when('peace') };
		this.home = [
			...s.map!.shaped.flatMap((x, h) => (x === me ? [h] : [])),
			...this.races.flatMap((x) => [x.home, ...hexesOf(s, x.id)]),
			...this.cities.map((c) => c.hex)
		];
		this.land = s.map!.terrain.flatMap((x, h) => (has(x, 'water') ? [] : [h]));
	}
	get map() {
		return this.s.map!;
	}
	get harsh() {
		return this.s.settings.turns.npc ?? 'normal';
	}
	pick<T>(list: readonly T[]): T {
		return list[Math.floor(this.r() * list.length)];
	}
	/** Earlier entries of a list are likelier. */
	first<T>(list: readonly T[]): T {
		return list[Math.floor(this.r() ** 1.6 * list.length)];
	}
	best<T>(list: readonly T[], worth: (x: T) => number): { x: T; worth: number } | undefined {
		let out: { x: T; worth: number } | undefined;
		for (const x of list) {
			const w = worth(x);
			if (w > -99 && (!out || w > out.worth)) out = { x, worth: w };
		}
		return out;
	}
	/** Rounds since these two peoples went to war or made peace. */
	since = (what: 'war' | 'peace', a: string, b: string) => this.s.round - (this.lately[what].get(`${a}|${b}`) ?? -99);
	near = (a: number, b: number) => distance(this.map, a, b);
	is = (h: number, trait: Parameters<typeof has>[1]) => has(this.map.terrain[h], trait);

	name(kind: NameKind, race?: Race | null, gender?: 'f' | 'm', used: string[] = []): string {
		const { s } = this;
		const taken = [s.races, s.cities, s.orders, s.armies, s.avatars, s.artifacts, s.map!.places, s.map!.rivers].flatMap(
			(x) => Object.values(x as Record<string, { name: string }>).map((y) => y.name)
		);
		const style = race && race.style !== 'world' ? race.style : s.settings.names.style;
		const wish: Wish = {
			kind,
			style,
			lang: s.lang,
			gender: gender ?? 'any',
			place: race?.name,
			used: [...taken, ...used]
		};
		return suggest(wish, 1, this.r)[0] ?? suggest({ ...wish, style: 'mixed' }, 1, this.r)[0] ?? '';
	}

	// How far it may go against others

	/** Is there a person behind this seat? Whoever has left still counts. */
	person = (id: SeatId | null | undefined) => !!id && id !== this.me && !this.s.seats[id]?.npc;
	atWar = (race: string | null | undefined) => !!race && this.races.some((x) => x.relations[race] === 'war');
	allied = (race: string | null | undefined) => !!race && this.races.some((x) => x.relations[race] === 'alliance');
	/** May it harm something of these owners that belongs to this people? */
	mayHarm(owners: (SeatId | null)[], race: string | null): boolean {
		if (owners.includes(this.me) || this.races.some((x) => x.id === race) || this.allied(race)) return false;
		if (this.harsh === 'merciless') return true;
		return this.atWar(race) && (this.harsh === 'normal' || !owners.some(this.person));
	}
	/** Land that nobody else has shaped or settled. */
	free(h: number): boolean {
		const { owner, shaped } = this.map;
		return (!owner[h] || this.races.some((x) => x.id === owner[h])) && (!shaped[h] || shaped[h] === this.me);
	}
	/** Places worth a look: around its own things, or anywhere. */
	spots(n: number, anywhere = 0.35): number[] {
		const size = this.map.terrain.length;
		return Array.from({ length: n }, () => {
			if (!this.home.length || this.r() < anywhere)
				return this.land.length && this.r() < 0.8 ? this.pick(this.land) : Math.floor(this.r() * size);
			let h = this.pick(this.home);
			for (let i = this.r() * 3; i > 0; i--) h = this.pick(neighbours(this.map, h));
			return h;
		});
	}
	patch = (h: number) => area(this.map, h, this.s.settings.map.area);
	/** How many hexes around an area pass a test, from 0 to 1. */
	around(hexes: number[], ok: (h: number) => boolean): number {
		const ring = new Set(hexes.flatMap((h) => neighbours(this.map, h)).filter((h) => !hexes.includes(h)));
		return ring.size ? [...ring].filter(ok).length / ring.size : 0;
	}
	livable(h: number, kind?: string): boolean {
		const x = this.map.terrain[h];
		if (kind === 'merfolk') return x === 'coast' || x === 'lake' || x === 'reef';
		return !noCity.includes(x) && !has(x, 'water') && !has(x, 'impassable');
	}
	/** Food, water and room for a settlement. */
	soil(h: number): number {
		const near = neighbours(this.map, h);
		return (
			(this.is(h, 'fertile') ? 0.6 : this.is(h, 'barren') ? -0.5 : 0) +
			(near.some((x) => this.is(x, 'water')) ? 0.3 : 0) +
			(Object.values(this.map.rivers).some((x) => x.hexes.includes(h)) ? 0.3 : 0) +
			(['frost', 'drought', 'storm'].includes(this.map.climate[h]) ? -0.3 : 0)
		);
	}
}

type Maker = (e: Eyes) => (Idea | undefined | false)[];

const land: Maker = (e) => {
	const { s, map } = e;
	const allowed = (x: Terrain) => s.lands.terrains[x];
	const wanted = e.nature.terrain.filter(allowed);
	const seat = s.seats[e.me].npc!.temper;
	const wet = map.terrain.filter((x) => has(x, 'water')).length / map.terrain.length;
	const found = e.best(
		e.spots(18).flatMap((h) => {
			// Mostly what it likes, sometimes what already lies next to the place.
			const next = map.terrain[e.pick(neighbours(map, h))];
			const terrain = wanted.length && e.r() < 0.75 ? e.first(wanted) : next;
			return allowed(terrain) ? [{ h, terrain, hexes: e.patch(h) }] : [];
		}),
		({ terrain, hexes }) => {
			const change = hexes.filter((h) => map.terrain[h] !== terrain);
			if (change.length < Math.max(1, hexes.length - 1) || !hexes.every((h) => e.free(h))) return -100;
			if (hexes.some((h) => cityAt(s, h)) && (has(terrain, 'water') || has(terrain, 'impassable'))) return -100;
			const water = hexes.filter((h) => e.is(h, 'water')).length / hexes.length;
			const same = e.around(hexes, (h) => map.terrain[h] === terrain);
			const rise = has(terrain, 'water') ? (water ? -1 : wet > 0.55 ? -0.8 : -0.1) : water * (wet > 0.55 ? 0.1 : -0.7);
			// Ranges and woods look better than single dots, but should not cover everything.
			return 0.7 + (same > 0 && same < 0.7 ? 0.6 : 0) + rise + (seat === 'shaper' ? 0.1 : 0) + e.r() * 0.5;
		}
	);
	return [
		found && {
			deed: 'land',
			a: { do: 'shapeLand', terrain: found.x.terrain, hexes: found.x.hexes },
			fit: Math.max(0.2, found.worth)
		}
	];
};

const river: Maker = (e) => {
	const { s, map } = e;
	const size = areaSteps(s).find((x) => x.size >= 3)?.size;
	if (!size) return [];
	// Distance of every hex to the nearest water.
	const far = map.terrain.map((x) => (has(x, 'water') ? 0 : Infinity));
	const queue = far.flatMap((d, h) => (d === 0 ? [h] : []));
	for (const h of queue)
		for (const n of neighbours(map, h))
			if (far[n] === Infinity) {
				far[n] = far[h] + 1;
				queue.push(n);
			}
	const taken = new Set(Object.values(map.rivers).flatMap((x) => x.hexes));
	const down = (from: number) => {
		const path = [from];
		while (path.length < Math.min(size, 7)) {
			const next = neighbours(map, path.at(-1)!).filter((h) => far[h] === far[path.at(-1)!] - 1 && !taken.has(h));
			if (!next.length || far[path.at(-1)!] <= 1) break;
			path.push(e.pick(next));
		}
		return path;
	};
	// First bring an unfinished river to the sea.
	for (const x of Object.values(map.rivers)) {
		const end = x.hexes.at(-1)!;
		if (!(far[end] > 1 && far[end] < Infinity)) continue;
		const [, ...path] = down(end);
		if (path.length)
			return [{ deed: 'river', a: { do: 'shapeLand', river: true, extend: x.id, hexes: path, size }, fit: 1.3 }];
	}
	const start = e.best(e.spots(24, 0.6), (h) =>
		far[h] < 2 || far[h] === Infinity || taken.has(h) || neighbours(map, h).some((n) => taken.has(n)) || !e.free(h)
			? -100
			: (e.is(h, 'high') ? 0.8 : 0) + (far[h] <= size ? 0.5 : 0) + e.r() * 0.3
	);
	if (!start) return [];
	const path = down(start.x);
	if (path.length < 2) return [];
	const fit = 0.4 + start.worth - Object.keys(map.rivers).length * 0.08;
	return [{ deed: 'river', a: { do: 'shapeLand', river: true, name: e.name('river'), hexes: path, size }, fit }];
};

const landmark: Maker = (e) => {
	const taken = Object.values(e.map.places).filter((p) => !p.region);
	const at = e.best(e.spots(8), (h) =>
		!e.free(h) || taken.some((p) => e.near(p.hexes[0], h) < 3) ? -100 : (e.is(h, 'water') ? -0.6 : 0) + e.r()
	);
	if (!at) return [];
	const kind = e.pick(landmarks.filter((x) => x !== 'other'));
	const a = { do: 'shapeLand', landmark: kind, name: e.name('land'), hexes: [at.x] };
	return [{ deed: 'landmark', a, fit: 0.9 - taken.length * 0.08 }];
};

const climate: Maker = (e) => {
	const { s, map } = e;
	const wanted = e.nature.climate.filter((x) => s.lands.climates[x]);
	const list = wanted.length ? wanted : climates.filter((x) => s.lands.climates[x]);
	const found = e.best(
		e.spots(12).map((h) => ({ hexes: e.patch(h), climate: e.first(list) })),
		({ hexes, climate }) => {
			const change = hexes.filter((h) => map.climate[h] !== climate).length;
			if (!hexes.every((h) => e.free(h)) || change < Math.min(2, hexes.length)) return -100;
			const same = e.around(hexes, (h) => map.climate[h] === climate);
			const hot = climate === 'heat' || climate === 'drought';
			const cold = climate === 'frost' || climate === 'snow';
			const clash = hexes.some(
				(h) =>
					(hot && ['glacier', 'tundra'].includes(map.terrain[h])) ||
					(cold && ['desert', 'jungle'].includes(map.terrain[h])) ||
					(climate !== 'temperate' && climate !== 'rain' && cityAt(s, h))
			);
			return 0.8 + (same > 0 && same < 0.7 ? 0.5 : 0) - (clash ? 0.8 : 0) + e.r() * 0.4;
		}
	);
	return [
		found && {
			deed: 'climate',
			a: { do: 'shapeClimate', climate: found.x.climate, hexes: found.x.hexes },
			fit: Math.max(0.1, found.worth)
		}
	];
};

/** Light or shadow over land, peoples, cities and orders. */
const align: Maker = (e) => {
	const { s, map } = e;
	const dir = e.nature.align || (e.r() < 0.5 ? 1 : -1);
	const out: Idea[] = [];
	const hexes = e.patch(e.spots(1, 0.2)[0]);
	const mean = hexes.reduce((n, h) => n + map.align[h], 0) / hexes.length;
	if (hexes.every((h) => e.free(h)) && Math.abs(mean) < 4)
		out.push({ deed: 'alignLand', a: { do: 'alignLand', dir, hexes }, fit: e.nature.align ? 0.9 : 0.3, dir });
	const things = [
		...alive(s.races).map((x) => ({ t: 'race', id: x.id, race: x.id, owners: x.creators, align: x.align })),
		...alive(s.cities)
			.filter((c) => c.level > 0)
			.map((x) => ({ t: 'city', id: x.id, race: x.race, owners: [x.by], align: x.align })),
		...alive(s.orders).map((x) => ({ t: 'order', id: x.id, race: x.race, owners: [x.by], align: x.align }))
	];
	const found = e.best(things, (x) => {
		const mine = x.owners.includes(e.me);
		// A whisper is no attack, but a gentle god leaves the peoples of others in peace.
		if (dir < 0 && !mine && e.harsh === 'gentle' && x.owners.some(e.person)) return -100;
		if (x.align * dir >= 3 || s.used.includes(`align:${x.id}`)) return -100;
		// Once something has changed sides it becomes less interesting.
		return (mine ? 0.3 : dir < 0 ? 0.5 : 0) - x.align * dir * 0.15 + (x.t === 'race' ? 0.2 : 0) + e.r() * 0.7;
	});
	if (found) {
		const { t, id } = found.x;
		out.push({ deed: 'align', a: { do: 'align', dir, target: { t, id } }, fit: e.nature.align ? 0.8 : 0.35, dir });
	}
	return out;
};

const peoples: Maker = (e) => {
	const { s, map } = e;
	const all = alive(s.races);
	const seats = Object.values(s.seats).filter((p) => p.inGame && !p.removed).length;
	const taken = map.owner.flatMap((x, h) => (x ? [h] : []));
	const out: Idea[] = [];
	const state = (k: Kind) => (s.raceList.any ? 'ok' : s.raceList.kinds[k]);
	const free = kinds.filter((k) => state(k) !== 'no');
	const liked = e.nature.kinds.filter((k) => free.includes(k));
	const present = new Set(all.map((x) => x.kind));
	const kind = e.best(
		[...liked, ...free],
		(k) => (liked.includes(k) ? 0.9 : 0) + (present.has(k) ? -0.8 : 0) + (state(k) === 'extra' ? -0.4 : 0) + e.r()
	)?.x;
	if (kind && all.length < seats * 2 + 2) {
		const at = e.best([...e.spots(30, 0.5), ...e.spots(10, 0)], (h) => {
			if (!e.livable(h, kind) || map.owner[h]) return -100;
			const near = Math.min(9, ...taken.map((x) => e.near(x, h)));
			if (near < 3) return -100;
			return (
				e.soil(h) + near * 0.12 + (map.shaped[h] === e.me ? 0.4 : e.person(map.shaped[h]) ? -0.4 : 0) + e.r() * 0.5
			);
		});
		const style = s.settings.names.style === 'mixed' ? KINDS[kind] : s.settings.names.style;
		const race = { name: '', style } as Race;
		const name = at && e.name('people', race);
		// The first people matters most. Without one, two whole ages are hard to fill.
		const fit = [s.age ? 2.6 : 1, 0.8, 0.35, 0.15][Math.min(3, e.races.length)];
		if (at && name)
			out.push({
				deed: 'race',
				a: {
					do: 'createRace',
					kind,
					name,
					style,
					hex: at.x,
					align: e.nature.align,
					city: s.settings.rules.firstCity ? e.name('place', race, undefined, [name]) : undefined
				},
				fit
			});
	}
	// An old people that still has descendants is cheaper, and has a history already.
	const old = heirs(s);
	if (old.length && all.length < seats * 2 + 2) {
		const x = e.pick(old);
		const at = e.best(
			map.terrain.flatMap((_, h) => (map.owner[h] ? [] : [h])),
			(h) => (e.livable(h, x.kind as Kind) ? e.soil(h) - e.near(x.from, h) * 0.3 : -100)
		);
		const style = x.style === 'world' ? s.settings.names.style : x.style;
		const a = { do: 'createRace', from: x.id, kind: x.kind, name: x.now, style, hex: at?.x, align: e.nature.align };
		const fit = [s.age ? 2.8 : 1.4, 0.9, 0.4, 0.15][Math.min(3, e.races.length)];
		if (at) out.push({ deed: 'race', a, fit });
	}
	const parent = e.races.length ? e.pick(e.races) : undefined;
	if (parent && all.length < seats * 2 + 2 && !e.races.some((x) => x.parent === parent.id)) {
		const own = [parent.home, ...hexesOf(s, parent.id)];
		const at = e.best(
			map.terrain.flatMap((_, h) => (map.owner[h] ? [] : [h])),
			(h) => {
				if (!e.livable(h, parent.kind)) return -100;
				const near = Math.min(...own.map((x) => e.near(x, h)));
				return near > s.settings.need.subrace ? -100 : near * 0.2 + e.soil(h);
			}
		);
		const name = at && e.name('people', parent);
		if (at && name) {
			const a = { do: 'createSubrace', parent: parent.id, name, style: parent.style, hex: at.x, align: e.nature.align };
			out.push({ deed: 'subrace', a, fit: 0.6 });
		}
	}
	return out;
};

const settle: Maker = (e) => {
	const { s, map } = e;
	if (!e.folk.length) return [];
	const race = e.pick(e.folk);
	const own = hexesOf(s, race.id);
	const cities = alive(s.cities).filter((c) => c.race === race.id && c.level > 0);
	const out: Idea[] = [];
	const reach = Math.max(1, s.settings.map.area);
	const others = alive(s.cities).map((c) => c.hex);
	const at = e.best(
		map.terrain.map((_, h) => h),
		(h) => {
			if ((map.owner[h] && map.owner[h] !== race.id) || !e.livable(h, race.kind) || others.includes(h)) return -100;
			if (own.length && !own.some((x) => e.near(x, h) <= reach)) return -100;
			const gap = Math.min(4, ...others.map((x) => e.near(x, h)));
			if (gap < 2) return -100;
			return e.soil(h) + gap * 0.15 + (map.owner[h] ? 0.2 : 0) + (h === race.home ? 0.5 : 0) + e.r() * 0.3;
		}
	);
	const name = at && e.name('place', race);
	if (at && name)
		out.push({
			deed: 'city',
			a: { do: 'commandRace', race: race.id, task: 'city', hex: at.x, name },
			fit: [2, 1, 0.6, 0.3, 0.1][Math.min(4, cities.length)]
		});
	const edge = own.flatMap((h) => neighbours(map, h)).filter((h) => !map.owner[h] && !e.is(h, 'water'));
	const wide = e.best([...new Set(edge)], (h) => e.soil(h) + e.r() * 0.5);
	if (wide) {
		const hexes = e.patch(wide.x).filter((h) => !map.owner[h] && !e.is(h, 'impassable') && !e.is(h, 'water'));
		const a = { do: 'commandRace', race: race.id, task: 'settle', hexes: hexes.length ? hexes : [wide.x] };
		out.push({ deed: 'settle', a, fit: Math.max(0.1, 1 - own.length * 0.06) });
	}
	return out;
};

const works: Maker = (e) => {
	const { s } = e;
	const out: Idea[] = [];
	if (e.cities.length) {
		const city = e.pick(e.cities);
		const race = s.races[city.race];
		const base = { do: 'commandCity', city: city.id };
		if (s.settings.rules.citySize && city.level < 4 && city.grownBy !== s.round)
			out.push({ deed: 'grow', a: { ...base, task: 'grow' }, fit: city.level < 3 ? 0.9 : 0.4 });
		const sea = neighbours(e.map, city.hex).some((h) => e.is(h, 'water'));
		const missing = e.nature.buildings.filter(
			(x) => (x === 'wonder' || !city.buildings.some((b) => b.kind === x)) && (x !== 'harbour' || sea)
		);
		if (missing.length && city.buildings.length < 6) {
			const building = e.first(missing);
			const own = building === 'wonder' || e.r() < 0.35;
			const name = own ? e.name(building === 'wonder' ? 'wonder' : 'building', race) : '';
			out.push({ deed: 'build', a: { ...base, task: 'build', building, name }, fit: 1 - city.buildings.length * 0.12 });
		}
		const made = alive(s.artifacts).filter((x) => x.by === e.me).length;
		if (made < 3)
			out.push({
				deed: 'artifact',
				a: {
					...base,
					task: 'artifact',
					name: e.name('artifact', race),
					artifactKind: e.pick(['weapon', 'armour', 'jewel', 'book', 'relic']),
					bonus: e.nature.align < 0 && e.r() < 0.3 ? -1 : 1,
					when: { on: e.pick(['always', 'attack', 'defence']) }
				},
				fit: 0.9 - made * 0.25
			});
		if (s.settings.rules.citySize && city.level < 4)
			out.push({
				deed: 'eventSize',
				a: { do: 'event', task: 'size', dir: 1, target: { t: 'city', id: city.id } },
				fit: 0.6
			});
	}
	const learners = [
		...e.races.map((x) => ({ t: 'race', id: x.id, x })),
		...e.cities.map((x) => ({ t: 'city', id: x.id, x }))
	];
	if (learners.length) {
		const to = e.best(learners, ({ x }) => e.r() - x.advances.length * 0.2)!.x;
		const art = e.pick(e.nature.arts);
		const known = [...alive(s.races), ...alive(s.cities)].flatMap((x) => x.advances.map((v) => v.name));
		const name = e.name(art, null, undefined, known);
		if (name && !known.some((x) => x.toLowerCase() === name.toLowerCase()))
			out.push({
				deed: 'advance',
				a: {
					do: 'advance',
					target: { t: to.t, id: to.id },
					name,
					military: art === 'war',
					sea: art === 'ships',
					...(art === 'advance' ? {} : { field: 'craft' })
				},
				fit: 1 - to.x.advances.length * 0.1
			});
	}
	return out;
};

const orders: Maker = (e) => {
	const { s } = e;
	const mine = alive(s.orders).filter((o) => o.by === e.me);
	const whispers = ['tempter', 'trickster', 'mother'].includes(s.seats[e.me].npc!.temper);
	const found = e.best(alive(s.races), (x) => {
		const own = e.races.includes(x);
		const there = mine.filter((o) => o.race === x.id).length;
		if (there > (own ? 1 : 0) || (!own && !whispers)) return -100;
		return (own ? 0.4 : 0.6) - there * 0.4 + e.r() * 0.5;
	});
	if (!found) return [];
	const race = found.x;
	const city = alive(s.cities).find((c) => c.race === race.id && c.level > 0);
	const a = {
		do: 'createOrder',
		race: race.id,
		...(city ? { city: city.id } : {}),
		kind: e.first(e.nature.orders),
		name: e.name('order', race)
	};
	return [{ deed: 'order', a, fit: 1 - mine.length * 0.12 }];
};

const peace: Maker = (e) => {
	const { s } = e;
	const out: Idea[] = [];
	for (const race of e.folk) {
		const base = { do: 'commandRace', race: race.id };
		const others = alive(s.races).filter((x) => !e.races.includes(x));
		const foes = others.filter((x) => race.relations[x.id] === 'war');
		// Nobody makes peace the moment the horns have sounded.
		const foe = foes.find((x) => e.since('war', race.id, x.id) >= 2);
		if (foes.length && !foe) continue;
		if (foe) {
			const ready = e.armies.filter((m) => m.state === 'ready').length;
			out.push({ deed: 'peace', a: { ...base, task: 'peace', other: foe.id }, fit: ready ? 0.5 : 1 });
			continue;
		}
		const next = e.best(others, (x) => {
			const far = e.near(race.home, x.home);
			if (race.relations[x.id] || far > 16) return -100;
			return -far * 0.05 - Math.abs(race.align - x.align) * 0.15 + e.r() * 0.6;
		});
		const friends = Object.values(race.relations).filter((x) => x === 'alliance').length;
		if (next && friends < 2)
			out.push({ deed: 'alliance', a: { ...base, task: 'alliance', other: next.x.id }, fit: 0.7 - friends * 0.3 });
		const wars = Object.values(race.relations).filter((x) => x === 'war').length;
		const prey = e.best(others, (x) => {
			const far = e.near(race.home, x.home);
			if (race.relations[x.id] || e.allied(x.id) || far > 16 || e.since('peace', race.id, x.id) < 4) return -100;
			if (e.harsh === 'gentle' && x.creators.some(e.person)) return -100;
			return -far * 0.05 + Math.abs(race.align - x.align) * 0.15 + e.r() * 0.6;
		});
		if (prey && !wars) out.push({ deed: 'war', a: { ...base, task: 'war', other: prey.x.id }, fit: 0.8 });
	}
	return out;
};

const strength = (s: Game, m: Army) =>
	s.settings.rules.orders ? Object.values(troopsOf(s, m)).reduce((n, x) => n + x, 0) / 12 : 1;

const armies: Maker = (e) => {
	const { s } = e;
	const out: Idea[] = [];
	const wars = e.races.some((x) => Object.values(x.relations).includes('war')) || e.harsh === 'merciless';
	const city = e.best(e.cities, () => e.r())?.x;
	if (city && e.armies.length < 1 + e.cities.length)
		out.push({
			deed: 'army',
			a: { do: 'commandCity', city: city.id, task: 'army', name: e.name('army', s.races[city.race]) },
			fit: (wars ? 1.2 : 0.6) / (1 + e.armies.length)
		});
	for (const m of e.armies) {
		const base = { do: 'commandRace', race: m.race, army: m.id };
		if (m.state === 'scattered') {
			out.push({ deed: 'reform', a: { ...base, task: 'reform' }, fit: 1 });
			continue;
		}
		if (Object.values(s.pending).some((p) => p.action.army === m.id)) continue;
		const goals = [
			...new Set([
				...alive(s.cities)
					.filter((c) => c.level > 0)
					.map((c) => c.hex),
				...alive(s.armies).map((x) => x.hex)
			])
		];
		const at = e.best(goals, (h) => {
			const foes = enemiesAt(s, e.me, m, h);
			const all = [...foes.armies, ...(foes.city ? [foes.city] : [])];
			if (!all.length || !all.every((x) => e.mayHarm([x.by, ...(s.races[x.race]?.creators ?? [])], x.race)))
				return -100;
			const way = marchInfo(s, m, h);
			if (way.why || way.storm || way.extra > 2) return -100;
			const against = foes.armies.reduce((n, x) => n + strength(s, x), 0);
			const walls = foes.city?.buildings.some((b) => b.kind === 'wall') ? 0.3 : 0;
			return 0.6 + strength(s, m) - against - walls + (foes.city ? 0.6 : 0) - way.far * 0.05 + e.r() * 0.3;
		});
		if (at && at.worth > 0.2)
			out.push({ deed: 'declare', a: { ...base, task: 'march', to: at.x, attack: true }, fit: at.worth });
	}
	return out;
};

const heroes: Maker = (e) => {
	const { s } = e;
	const out: Idea[] = [];
	const mine = livingAvatars(s).filter((v) => v.by === e.me);
	const races = e.races.filter((x) => !x.gone);
	const dead = alive(s.avatars).find((v) => v.by === e.me && !v.alive);
	if (dead) {
		const hex = races[0]?.home ?? dead.hex;
		out.push({ deed: 'resurrect', a: { do: 'resurrect', avatar: dead.id, hex }, fit: 0.9 });
	}
	if (mine.length < 1 + s.age && !dead) {
		const race = races.length ? e.pick(races) : null;
		const city = e.cities.find((c) => c.race === race?.id);
		const gender = e.r() < 0.5 ? 'f' : 'm';
		const tier = s.settings.rules.avatars && e.r() < 0.2 ? 'monstrous' : 'heroic';
		const list = <T extends { on: string }>(kind: 'gift' | 'flaw', from: readonly T[], n: number) =>
			from
				.map((when, i) => ({ when, name: t(`npc_${kind}_${i + 1}`, {}, s.lang), at: e.r() }))
				.sort((a, b) => a.at - b.at)
				.slice(0, n)
				.map(({ when, name }) => ({ when, name }));
		out.push({
			deed: 'avatar',
			a: {
				do: 'createAvatar',
				name: e.name('person', race, gender),
				epithet: e.name('epithet', race, gender),
				hex: city?.hex ?? race?.home ?? e.spots(1, 0)[0],
				race: race?.id,
				form: e.first(e.nature.forms),
				calling: e.pick(e.nature.callings),
				tier,
				align: e.nature.align * 2,
				strengths: list('gift', GIFTS, tier === 'heroic' ? 2 : 3),
				weaknesses: list('flaw', FLAWS, tier === 'heroic' ? 1 : 2)
			},
			fit: (race ? 1 : 0.4) / (1 + mine.length)
		});
	}
	for (const v of mine) {
		const base = { do: 'commandAvatar', avatar: v.id };
		const treasure = alive(s.artifacts).find(
			(x) =>
				(x.place.t === 'hex' && x.place.id === v.hex) ||
				(x.place.t === 'city' && s.cities[x.place.id]?.hex === v.hex && s.cities[x.place.id].race === v.race) ||
				(x.place.t === 'order' && x.place.id === v.order)
		);
		if (treasure) out.push({ deed: 'take', a: { ...base, task: 'take', artifact: treasure.id }, fit: 1 });
		const led = e.armies.some((m) => m.leader === v.id);
		const army = e.armies.find((m) => !m.leader && m.state === 'ready' && e.near(m.hex, v.hex) <= 1);
		if (army && !led && v.tier !== 'titanic')
			out.push({ deed: 'lead', a: { ...base, task: 'lead', army: army.id }, fit: 0.9 });
		const foes = livingAvatars(s).filter((x) => e.mayHarm([x.by, ...(s.races[x.race ?? '']?.creators ?? [])], x.race));
		const near = foes.find((x) => e.near(x.hex, v.hex) <= 1);
		if (near && s.settings.rules.avatars) {
			const fit = 0.8 + (v.level - near.level) * 0.3;
			if (fit > 0.2) out.push({ deed: 'challenge', a: { ...base, task: 'challenge', foe: near.id }, fit });
		} else if (!led) {
			// Towards a rival, a treasure or simply the next city.
			const loose = alive(s.artifacts).flatMap((x) => (x.place.t === 'hex' ? [x.place.id] : []));
			const goals = [...foes.map((x) => x.hex), ...loose, ...e.cities.map((c) => c.hex)].filter((h) => h !== v.hex);
			if (goals.length)
				out.push({
					deed: 'avatarMove',
					a: { ...base, task: 'move', to: e.first(goals) },
					fit: loose.length ? 0.8 : 0.4
				});
		}
	}
	return out;
};

const doom: Maker = (e) => {
	const { s, map } = e;
	const terrain = e.first(
		(['ash', 'waste', 'volcano', 'chasm', 'swamp', 'desert'] as const).filter((x) => s.lands.terrains[x])
	);
	const owners = (hexes: number[]) => {
		const inside = (h: number) => hexes.includes(h);
		return [
			...hexes.flatMap((h) => (map.owner[h] ? [{ by: s.races[map.owner[h]!].creators, race: map.owner[h] }] : [])),
			...hexes.flatMap((h) => (map.shaped[h] && !map.owner[h] ? [{ by: [map.shaped[h]], race: null }] : [])),
			...[...alive(s.cities), ...alive(s.armies), ...alive(s.orders)]
				.filter((x) => inside(x.hex))
				.map((x) => ({ by: [x.by], race: x.race as string | null })),
			...livingAvatars(s)
				.filter((v) => inside(v.hex))
				.map((v) => ({ by: [v.by], race: v.race }))
		];
	};
	const wild = e.spots(8, 0.9).map((h) => ({ hexes: e.patch(h), city: undefined as City | undefined }));
	const towns = alive(s.cities)
		.filter((c) => c.level > 0 && !e.cities.includes(c))
		.map((c) => ({ hexes: e.patch(c.hex), city: c as City | undefined }));
	const at = e.best([...wild, ...towns], ({ hexes, city }) => {
		const all = owners(hexes);
		if (city ? !all.every((x) => e.mayHarm(x.by, x.race)) : all.length) return -100;
		return (city ? 0.9 : 0.35) + e.r() * 0.3 - (e.is(hexes[0], 'water') ? 0.2 : 0);
	});
	if (!at) return [];
	const { hexes, city } = at.x;
	const a = {
		do: 'catastrophe',
		name: e.name('disaster', city ? s.races[city.race] : null),
		hexes,
		// A city needs ground to stand on.
		terrain: city ? undefined : terrain,
		hits: city ? [{ t: 'city', id: city.id, ruin: e.harsh === 'merciless' && e.r() < 0.4 }] : []
	};
	return city || terrain ? [{ deed: 'catastrophe', a, fit: at.worth }] : [];
};

const FIRST: Maker[] = [land, river, landmark, climate, align, peoples];
const LATER: Maker[] = [settle, works, orders, peace, armies, heroes, doom];
/** Everything that comes to its mind right now. */
export const ideas = (e: Eyes): Idea[] =>
	[...FIRST, ...(alive(e.s.races).length || e.s.age ? LATER : [doom])]
		.flatMap((make) => make(e))
		.filter((x): x is Idea => !!x && x.fit > 0);
