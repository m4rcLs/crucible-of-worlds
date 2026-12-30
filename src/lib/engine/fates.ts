import { addRace, harm, moveArtifact } from './actions.ts';
import { has, KINDS, kinds, noCity, type Calling, type Climate, type Kind, type Terrain } from './catalog.ts';
import { area, distance, neighbours } from './hex.ts';
import { alive, cityAt, find, hexesOf, livingAvatars, players, TABLE } from './query.ts';
import { regrow } from './regions.ts';
import type { Tx } from './tx.ts';
import type { Avatar, City, Game, Invention, Race, Ref, SeatId, Spot, WorldMap } from './types.ts';

/**
 * The events of the Director. Each one knows where it could happen and what it does there. They only change the world
 * in ways that the gods could change it too. Texts are in the message files: omen_<key>_<t|a|e|d>.
 */
export interface Fate {
	mood: 1 | 0 | -1;
	weight: 1 | 2 | 3;
	/** How much sense it makes in each age. */
	ages: [number, number, number];
	/** Events that make this one likelier. */
	after: string[];
	/** Order, calling and artifact that can come out of it. */
	kin: [order: string, calling: Calling, artifact: string];
	/** Sometimes the state of the world makes it likelier or less likely. */
	urge?(w: Lay): number;
	where(w: Lay): Spot[];
	/** Changes the world and tells what the chronicle needs beyond the place. */
	happen(tx: Tx, at: Spot, w: Lay): Record<string, any>;
}

/** The lay of the land, looked up once for all events of a round. */
export class Lay {
	s: Game;
	m: WorldMap;
	races: Race[];
	/** Cities that still stand. */
	cities: City[];
	heroes: Avatar[];
	/** Hexes of every people. */
	land: Map<string, number[]>;
	private all: number[];
	private towns: Map<number, City>;
	private wet: Set<number>;

	constructor(s: Game) {
		this.s = s;
		this.m = s.map!;
		this.races = alive(s.races);
		this.cities = alive(s.cities).filter((c) => c.level > 0);
		// Whoever fights a duel or a battle right now is left alone.
		const busy = new Set(Object.values(s.battles).flatMap((b) => [...b.a, ...b.d]));
		this.heroes = livingAvatars(s).filter((v) => !busy.has(v.id));
		this.land = new Map(this.races.map((r) => [r.id, hexesOf(s, r.id)]));
		this.all = this.m.terrain.map((_, h) => h);
		this.towns = new Map(this.cities.map((c) => [c.hex, c]));
		this.wet = new Set(Object.values(this.m.rivers).flatMap((r) => r.hexes));
	}
	is = (h: number, trait: Parameters<typeof has>[1]) => has(this.m.terrain[h], trait);
	dry = (h: number) => !this.is(h, 'water');
	town = (h: number) => this.towns.get(h);
	river = (h: number) => this.wet.has(h);
	near = (h: number) => neighbours(this.m, h);
	far = (a: number, b: number) => distance(this.m, a, b);
	/** Every place whose surroundings offer enough hexes that pass the test. */
	places(centre: (h: number) => boolean, size: number, ok: (h: number) => boolean, least: number): Spot[] {
		return this.all.flatMap((h) => {
			if (!centre(h)) return [];
			const hexes = area(this.m, h, size).filter(ok);
			return hexes.length >= least ? [{ hex: h, hexes }] : [];
		});
	}
	/** Free land at the border of a people, best places first. */
	border(race: string, worth: (h: number) => number, most: number): number[] {
		const own = this.land.get(race) ?? [];
		const free = new Set(own.flatMap(this.near).filter((h) => !this.m.owner[h] && this.livable(h)));
		return [...free].sort((a, b) => worth(b) - worth(a) || a - b).slice(0, most);
	}
	livable = (h: number) => this.dry(h) && !noCity.includes(this.m.terrain[h]) && !this.is(h, 'impassable');
	/** Pairs of peoples in this relation, with the place where they are closest to each other. */
	pairs(relation: 'war' | 'alliance' | undefined, most = Infinity): Spot[] {
		return this.races.flatMap((a, i) =>
			this.races.slice(i + 1).flatMap((b): Spot[] => {
				if (a.relations[b.id] !== relation) return [];
				const [x, y] = [a, b].map((r) => (this.land.get(r.id)!.length ? this.land.get(r.id)! : [r.home]));
				let best = [Infinity, x[0]];
				for (const p of x) {
					for (const q of y) {
						const d = this.far(p, q);
						if (d < best[0]) best = [d, p];
						if (d <= 1) break;
					}
					if (best[0] <= 1) break;
				}
				if (best[0] > most) return [];
				return [{ hex: best[1], hexes: [best[1]], ref: { t: 'race', id: a.id }, other: { t: 'race', id: b.id } }];
			})
		);
	}
	things(t: Ref['t'], list: { id: string; hex: number }[]): Spot[] {
		return list.map((x) => ({ hex: x.hex, hexes: [x.hex], ref: { t, id: x.id } }));
	}
	folk = (list: Race[]) =>
		this.things(
			'race',
			list.map((r) => ({ id: r.id, hex: r.home }))
		);
	/** Hexes a people can do without: at the edge, without a city, the poorest first. */
	edge(race: string, most: number): number[] {
		const own = this.land.get(race) ?? [];
		const home = this.s.races[race].home;
		const poor = (h: number) =>
			(this.is(h, 'barren') ? 4 : 0) + (HARSH.includes(this.m.climate[h]) ? 3 : 0) + this.far(h, home) / 4;
		return own
			.filter((h) => h !== home && !this.towns.has(h) && this.near(h).some((n) => this.m.owner[n] !== race))
			.sort((a, b) => poor(b) - poor(a) || a - b)
			.slice(0, most);
	}
}

const HARSH: Climate[] = ['drought', 'frost', 'snow', 'storm'];
const WOODS: Terrain[] = ['forest', 'jungle', 'woodhills', 'enchanted'];

// What events do to the world

/** The first of these lands or climates that the group allows. */
const land = (s: Game, ...list: Terrain[]) => list.find((x) => s.lands.terrains[x]);
const sky = (s: Game, ...list: Climate[]) => list.find((x) => s.lands.climates[x]);

function turnLand(tx: Tx, hexes: number[], terrain: Terrain) {
	const before = tx.s.map!.terrain;
	const change = hexes.filter((h) => before[h] !== terrain);
	for (const h of change) tx.set(`map.terrain.${h}`, terrain);
	if (change.length) regrow(tx, change, before);
}
function turnSky(tx: Tx, hexes: number[], climate: Climate) {
	for (const h of hexes) if (tx.s.map!.climate[h] !== climate) tx.set(`map.climate.${h}`, climate);
}
/** Every city in the struck area loses its wall, its calm and a step in size. */
const batter = (tx: Tx, hexes: number[]) =>
	hexes.flatMap((h) => {
		const c = cityAt(tx.s, h);
		return c && c.level > 0 ? [harm(tx, { t: 'city', id: c.id }, [h])] : [];
	});
const put = (tx: Tx, ref: Ref, field: string, value: unknown) => tx.set(`${TABLE[ref.t]}.${ref.id}.${field}`, value);

/** A name that nothing in this world has yet, in the language of the world. */
function name(tx: Tx, kind: Invention, style = tx.s.settings.names.style): string {
	const { s } = tx;
	const used = [s.races, s.cities, s.orders, s.armies, s.avatars, s.artifacts, s.map!.places].flatMap((x) =>
		Object.values(x as Record<string, { name: string }>).map((y) => y.name)
	);
	const arts = [...alive(s.races), ...alive(s.cities)].flatMap((x) => x.advances.map((y) => y.name));
	if (!tx.ctx.invent) throw new Error('Only the server invents names');
	return tx.ctx.invent(kind, style, s.lang, [...used, ...arts]);
}
const words = {
	curse: {
		en: ['Curse of the pale star', 'Shadow in the blood', 'The sleepless voice', 'Frost in the heart'],
		de: ['Fluch des bleichen Sterns', 'Schatten im Blut', 'Die schlaflose Stimme', 'Frost im Herzen']
	},
	favour: {
		en: ['Blessing of the old stones', 'Fire that does not burn', 'The unbroken word', 'Light at their back'],
		de: ['Segen der alten Steine', 'Feuer, das nicht verbrennt', 'Das ungebrochene Wort', 'Licht im Rücken']
	}
};
/** The god who has made the least gets what nobody has made. */
function patron(tx: Tx): SeatId {
	const { s } = tx;
	const worth = (id: SeatId) =>
		3 * alive(s.races).filter((r) => r.creators.includes(id)).length +
		2 * alive(s.cities).filter((c) => c.level > 0 && c.by === id).length +
		[...alive(s.orders), ...alive(s.artifacts)].filter((x) => x.by === id).length +
		2 * livingAvatars(s).filter((v) => v.by === id).length;
	const all = players(s).map((p) => ({ id: p.id, worth: worth(p.id) }));
	const least = Math.min(...all.map((x) => x.worth));
	const list = all.filter((x) => x.worth === least);
	return list[Math.floor(tx.random() * list.length)].id;
}
function mark(tx: Tx, at: Spot, good: boolean) {
	const v = tx.s.avatars[at.ref!.id];
	const list = words[good ? 'favour' : 'curse'][tx.s.lang];
	const what = list[Math.floor(tx.random() * list.length)];
	put(tx, at.ref!, 'marks', [...v.marks, { name: what, good, until: tx.s.round + 3 }].slice(-12));
	return { what };
}
function relate(tx: Tx, at: Spot, value: 'war' | undefined) {
	const [a, b] = [at.ref!.id, at.other!.id];
	tx.set(`races.${a}.relations.${b}`, value);
	tx.set(`races.${b}.relations.${a}`, value);
	return {};
}
const lean = (tx: Tx, hexes: number[], dir: 1 | -1) => {
	for (const h of hexes) tx.set(`map.align.${h}`, tx.s.map!.align[h] + dir);
	return {};
};
/** Full worlds quarrel, empty ones are found by strangers. */
const crowd = (w: Lay) => w.races.length / Math.max(2, players(w.s).length);

export const FATES: Record<string, Fate> = {
	// Land and sky

	drought: {
		mood: -1,
		weight: 1,
		ages: [3, 3, 1.5],
		after: [],
		kin: ['rangers', 'cleric', 'relic'],
		where: (w) =>
			sky(w.s, 'drought')
				? w.places(
						(h) => w.dry(h) && !HARSH.includes(w.m.climate[h]),
						7,
						(h) => w.dry(h) && w.m.climate[h] !== 'drought',
						5
					)
				: [],
		happen(tx, at) {
			turnSky(tx, at.hexes, 'drought');
			return {};
		}
	},
	winter: {
		mood: -1,
		weight: 1,
		ages: [3, 2.5, 1.5],
		after: ['eruption'],
		kin: ['rangers', 'fighter', 'armour'],
		where(w) {
			const climate = sky(w.s, 'frost', 'snow');
			const free = (h: number) => w.dry(h) && !['frost', 'snow'].includes(w.m.climate[h]);
			return climate ? w.places((h) => free(h) && !w.is(h, 'barren'), 7, free, 5) : [];
		},
		happen(tx, at) {
			turnSky(tx, at.hexes, sky(tx.s, 'frost', 'snow')!);
			return {};
		}
	},
	storm: {
		mood: -1,
		weight: 1,
		ages: [2.5, 2, 1.5],
		after: ['winter'],
		kin: ['pirates', 'thief', 'jewel'],
		where: (w) =>
			sky(w.s, 'storm')
				? w.places(
						(h) => w.dry(h) && w.near(h).some((n) => w.is(n, 'water')),
						7,
						(h) => w.m.climate[h] !== 'storm',
						5
					)
				: [],
		happen(tx, at) {
			turnSky(tx, at.hexes, 'storm');
			return {};
		}
	},
	flood: {
		mood: -1,
		weight: 2,
		ages: [2, 2, 1.5],
		after: ['storm', 'winter'],
		kin: ['guild', 'cleric', 'relic'],
		where(w) {
			const low = (h: number) =>
				w.dry(h) && !w.is(h, 'high') && !w.is(h, 'impassable') && w.m.terrain[h] !== 'swamp' && !w.is(h, 'fantasy');
			const wet = (h: number) => low(h) && (w.river(h) || w.near(h).some((n) => w.is(n, 'water')));
			return land(w.s, 'swamp') ? w.places(wet, 3, low, 2) : [];
		},
		happen(tx, at) {
			const hits = batter(tx, at.hexes);
			turnLand(tx, at.hexes, 'swamp');
			return { hits };
		}
	},
	fire: {
		mood: -1,
		weight: 1,
		ages: [2, 2, 1.5],
		after: ['drought'],
		kin: ['rangers', 'fighter', 'relic'],
		where(w) {
			const wood = (h: number) => WOODS.includes(w.m.terrain[h]) && !w.town(h);
			return land(w.s, 'ash', 'steppe', 'grass') ? w.places(wood, 7, wood, 3) : [];
		},
		happen(tx, at) {
			turnLand(tx, at.hexes, land(tx.s, 'ash', 'steppe', 'grass')!);
			return {};
		}
	},
	eruption: {
		mood: -1,
		weight: 3,
		ages: [1.6, 1, 0.8],
		after: ['quake'],
		kin: ['sect', 'wizard', 'weapon'],
		where: (w) =>
			land(w.s, 'volcano')
				? w.places(
						(h) => ['mountains', 'peaks', 'hills'].includes(w.m.terrain[h]) && !w.town(h),
						7,
						(h) => w.dry(h),
						3
					)
				: [],
		happen(tx, at) {
			const hits = batter(tx, at.hexes);
			const ash = land(tx.s, 'ash', 'waste');
			const rest = at.hexes.filter((h) => h !== at.hex && !cityAt(tx.s, h) && !has(tx.s.map!.terrain[h], 'high'));
			turnLand(tx, [at.hex], 'volcano');
			if (ash) turnLand(tx, rest, ash);
			return { hits };
		}
	},
	quake: {
		mood: -1,
		weight: 2,
		ages: [1.8, 1.4, 1.2],
		after: ['eruption'],
		kin: ['guild', 'wizard', 'relic'],
		where: (w) =>
			land(w.s, 'canyon', 'chasm')
				? w.places(
						(h) => w.dry(h) && !w.town(h) && !w.is(h, 'fantasy') && !['canyon', 'chasm'].includes(w.m.terrain[h]),
						7,
						(h) => w.dry(h),
						5
					)
				: [],
		happen(tx, at) {
			const hits = batter(tx, at.hexes);
			turnLand(tx, [at.hex], land(tx.s, 'canyon', 'chasm')!);
			return { hits };
		}
	},
	blight: {
		mood: -1,
		weight: 1,
		ages: [1, 1.5, 1.8],
		after: ['curse', 'temptation'],
		kin: ['sect', 'cleric', 'relic'],
		where: (w) =>
			w.places(
				(h) => w.dry(h) && w.m.align[h] > -3,
				7,
				(h) => w.dry(h) && w.m.align[h] > -4,
				5
			),
		happen: (tx, at) => lean(tx, at.hexes, -1)
	},
	spring: {
		mood: 1,
		weight: 1,
		ages: [1.6, 2, 1.5],
		after: ['drought', 'fire'],
		kin: ['sect', 'cleric', 'jewel'],
		where(w) {
			const poor = (h: number) =>
				w.dry(h) && !w.is(h, 'high') && !w.is(h, 'rough') && (w.is(h, 'barren') || w.m.climate[h] === 'drought');
			return land(w.s, 'grass') && sky(w.s, 'temperate', 'rain') ? w.places(poor, 7, poor, 3) : [];
		},
		happen(tx, at) {
			const m = tx.s.map!;
			turnSky(
				tx,
				at.hexes.filter((h) => m.climate[h] === 'drought'),
				sky(tx.s, 'temperate', 'rain')!
			);
			turnLand(
				tx,
				at.hexes.filter((h) => has(m.terrain[h], 'barren')),
				'grass'
			);
			return {};
		}
	},
	mild: {
		mood: 1,
		weight: 1,
		ages: [1, 1.8, 1.5],
		after: ['drought', 'winter', 'storm'],
		kin: ['guild', 'cleric', 'book'],
		where(w) {
			const bad = (h: number) => w.dry(h) && HARSH.includes(w.m.climate[h]);
			return sky(w.s, 'temperate') ? w.places(bad, 7, bad, 4) : [];
		},
		happen(tx, at) {
			turnSky(tx, at.hexes, 'temperate');
			return {};
		}
	},
	light: {
		mood: 1,
		weight: 1,
		ages: [1, 1.4, 1.4],
		after: ['blight', 'plague'],
		kin: ['sect', 'cleric', 'relic'],
		where: (w) =>
			w.places(
				(h) => w.dry(h) && w.m.align[h] < 3,
				7,
				(h) => w.dry(h) && w.m.align[h] < 4,
				5
			),
		happen: (tx, at) => lean(tx, at.hexes, 1)
	},
	island: {
		mood: 1,
		weight: 1,
		ages: [2, 0.7, 0.3],
		after: ['quake', 'eruption'],
		kin: ['pirates', 'thief', 'jewel'],
		where(w) {
			const open = (h: number) =>
				w.is(h, 'water') && w.near(h).length === 6 && w.near(h).every((n) => w.is(n, 'water'));
			return land(w.s, 'grass', 'forest', 'hills') ? w.places(open, 3, open, 2) : [];
		},
		happen(tx, at) {
			turnLand(tx, at.hexes, land(tx.s, 'grass', 'forest', 'hills')!);
			const high = land(tx.s, 'hills', 'woodhills', 'mountains');
			if (high) turnLand(tx, [at.hex], high);
			return {};
		}
	},
	star: {
		mood: 1,
		weight: 1,
		ages: [0.8, 1.2, 1.2],
		after: [],
		kin: ['scholars', 'wizard', 'weapon'],
		where: (w) =>
			w.places(
				(h) => w.livable(h) && !w.town(h),
				1,
				() => true,
				1
			),
		happen(tx, at) {
			const what = name(tx, 'artifact');
			const id = tx.id('x');
			tx.set(`artifacts.${id}`, {
				id,
				name: what,
				desc: '',
				gone: false,
				since: tx.s.round,
				kind: 'relic',
				by: patron(tx),
				bonus: 1,
				when: { on: 'always' },
				place: { t: 'hex', id: at.hex },
				equipped: false,
				history: [{ round: tx.s.round, text: 'made', who: what }]
			});
			return { what, ref: { t: 'artifact', id } };
		}
	},

	// Peoples

	newcomers: {
		mood: 1,
		weight: 2,
		ages: [0, 2, 0.8],
		after: ['island', 'eruption'],
		kin: ['guild', 'fighter', 'book'],
		urge: (w) => (crowd(w) < 1 ? 4 : crowd(w) < 1.6 ? 1 : 0.1),
		where(w) {
			const free = (h: number) => w.livable(h) && !w.m.owner[h];
			const homes = w.races.map((r) => r.home);
			return w.places((h) => free(h) && !homes.some((x) => w.far(x, h) < 5), 3, free, 3);
		},
		happen(tx, at) {
			const { s } = tx;
			const fits = (k: Kind) => k !== 'merfolk' && (s.raceList.any || s.raceList.kinds[k] === 'ok');
			const list = kinds.filter(fits);
			const kind = list.length
				? list[Math.floor(tx.random() * list.length)]
				: kinds.find((k) => s.raceList.kinds[k] !== 'no');
			if (!kind) return { nothing: true };
			const style = KINDS[kind];
			const id = addRace(
				tx,
				patron(tx),
				{ do: 'createRace', hex: at.hex, kind, style, name: name(tx, 'people', style) },
				null,
				true
			);
			for (const h of at.hexes) if (!tx.s.map!.owner[h]) tx.set(`map.owner.${h}`, id);
			const race = tx.s.races[id];
			return { what: race.name, kind, to: tx.s.seats[race.creators[0]].name, ref: { t: 'race', id } };
		}
	},
	harvest: {
		mood: 1,
		weight: 1,
		ages: [1, 2.2, 1.6],
		after: ['spring', 'mild', 'truce'],
		kin: ['guild', 'cleric', 'jewel'],
		where: (w) => w.folk(w.races.filter((r) => w.border(r.id, () => 0, 1).length)),
		happen(tx, at, w) {
			const race = at.ref!.id;
			const gain = w.border(race, (h) => (w.is(h, 'fertile') ? 1 : 0), 3);
			for (const h of gain) tx.set(`map.owner.${h}`, race);
			const town = w.cities.filter((c) => c.race === race && c.level < 3).sort((a, b) => a.level - b.level)[0];
			if (town && tx.s.settings.rules.citySize) {
				put(tx, { t: 'city', id: town.id }, 'level', town.level + 1);
				put(tx, { t: 'city', id: town.id }, 'calmSince', tx.s.round);
			}
			return { n: gain.length, hexes: gain };
		}
	},
	migration: {
		mood: 0,
		weight: 1,
		ages: [0.4, 2.2, 1.5],
		after: ['drought', 'winter', 'famine', 'flood', 'eruption'],
		kin: ['rangers', 'fighter', 'book'],
		urge: (w) => (crowd(w) >= 1 ? 1.3 : 0.6),
		where: (w) =>
			w.races.flatMap((a): Spot[] => {
				const own = w.land.get(a.id)!;
				const b = w.races
					.filter((x) => x.id !== a.id)
					.map((x) => ({ x, d: w.far(x.home, a.home) }))
					.sort((x, y) => x.d - y.d)[0]?.x;
				if (!b || own.length < 2) return [];
				const [to] = w.border(a.id, (h) => -w.far(h, b.home), 1);
				return to === undefined
					? []
					: [{ hex: to, hexes: [to], ref: { t: 'race', id: a.id }, other: { t: 'race', id: b.id } }];
			}),
		happen(tx, at, w) {
			const race = at.ref!.id;
			const goal = w.s.races[at.other!.id].home;
			const gain = w.border(race, (h) => -w.far(h, goal), 3);
			const lost = w.edge(race, w.land.get(race)!.length > 4 ? 2 : 1).filter((h) => !gain.some((g) => w.far(g, h) < 2));
			for (const h of lost) tx.set(`map.owner.${h}`, null);
			for (const h of gain) tx.set(`map.owner.${h}`, race);
			return { hexes: gain };
		}
	},
	quarrel: {
		mood: -1,
		weight: 2,
		ages: [0, 1, 1.8],
		after: ['migration', 'newcomers', 'famine', 'rift', 'theft'],
		kin: ['knights', 'fighter', 'weapon'],
		urge: (w) => (crowd(w) >= 1.5 ? 1.6 : 1),
		where: (w) => w.pairs(undefined, 3),
		happen: (tx, at) => relate(tx, at, 'war')
	},
	rift: {
		mood: -1,
		weight: 2,
		ages: [0, 0.8, 1.2],
		after: ['temptation', 'theft'],
		kin: ['spies', 'thief', 'book'],
		where: (w) => w.pairs('alliance'),
		happen: (tx, at) => relate(tx, at, undefined)
	},
	truce: {
		mood: 1,
		weight: 1,
		ages: [0.5, 1.6, 1.8],
		after: ['quarrel', 'plague', 'famine'],
		kin: ['scholars', 'cleric', 'book'],
		where: (w) => {
			const fighting = new Set(
				Object.values(w.s.battles).flatMap((b) => [...b.a, ...b.d].map((id) => w.s.armies[id]?.race))
			);
			return w.pairs('war').filter((x) => !fighting.has(x.ref!.id) && !fighting.has(x.other!.id));
		},
		happen: (tx, at) => relate(tx, at, undefined)
	},
	plague: {
		mood: -1,
		weight: 3,
		ages: [0, 1.2, 1.4],
		after: ['flood', 'famine', 'newcomers'],
		kin: ['sect', 'cleric', 'relic'],
		where: (w) => w.things('city', w.cities),
		happen(tx, at, w) {
			const c = tx.s.cities[at.ref!.id];
			const hits = [harm(tx, { t: 'city', id: c.id }, [c.hex])];
			const home = tx.s.races[c.race]?.home;
			const empty = w
				.near(c.hex)
				.filter((h) => w.m.owner[h] === c.race && h !== home && !w.town(h))
				.slice(0, 2);
			for (const h of empty) tx.set(`map.owner.${h}`, null);
			return { hits };
		}
	},
	famine: {
		mood: -1,
		weight: 2,
		ages: [0, 1.6, 1.4],
		after: ['drought', 'winter', 'storm', 'fire', 'blight'],
		kin: ['guild', 'thief', 'relic'],
		where: (w) => w.folk(w.races.filter((r) => w.land.get(r.id)!.length >= 4 && w.edge(r.id, 1).length)),
		happen(tx, at, w) {
			const race = at.ref!.id;
			const lost = w.edge(race, 3);
			for (const h of lost) tx.set(`map.owner.${h}`, null);
			const town = w.cities.filter((c) => c.race === race && c.level > 1).sort((a, b) => b.level - a.level)[0];
			const hits = town ? [harm(tx, { t: 'city', id: town.id }, [town.hex])] : [];
			return { n: lost.length, hexes: lost.length ? lost : [at.hex], hits };
		}
	},
	uprising: {
		mood: -1,
		weight: 3,
		ages: [0, 0.8, 1.4],
		after: ['famine', 'plague', 'temptation', 'mutiny'],
		kin: ['knights', 'fighter', 'weapon'],
		urge: (w) => (crowd(w) > 2.5 ? 0.3 : 1),
		where: (w) =>
			w.things(
				'city',
				w.cities.filter((c) => {
					const race = w.s.races[c.race];
					return race && !race.gone && race.home !== c.hex && w.m.owner[c.hex] === c.race;
				})
			),
		happen(tx, at, w) {
			const c = tx.s.cities[at.ref!.id];
			const old = tx.s.races[c.race];
			const from = { do: 'createSubrace', hex: c.hex, style: old.style, align: 0, name: name(tx, 'people', old.style) };
			const id = addRace(tx, c.by, from, old.id, true);
			for (const h of [c.hex, ...w.near(c.hex)])
				if (w.m.owner[h] === old.id && h !== old.home && (h === c.hex || !w.town(h))) tx.set(`map.owner.${h}`, id);
			tx.set(`cities.${c.id}.race`, id);
			return { what: tx.s.races[id].name, from: old.name, ref: { t: 'race', id } };
		}
	},
	resettled: {
		mood: 1,
		weight: 1,
		ages: [1, 2, 2],
		after: ['plague', 'truce', 'migration'],
		kin: ['guild', 'fighter', 'relic'],
		urge: () => 2,
		where: (w) =>
			w.things(
				'city',
				alive(w.s.cities).filter((c) => {
					const owner = w.m.owner[c.hex];
					return c.level === 0 && w.s.races[c.race] && !w.s.races[c.race].gone && (!owner || owner === c.race);
				})
			),
		happen(tx, at) {
			const c = tx.s.cities[at.ref!.id];
			tx.set(`cities.${c.id}.level`, 1);
			tx.set(`cities.${c.id}.calmSince`, tx.s.round);
			tx.set(`map.owner.${c.hex}`, c.race);
			return {};
		}
	},
	oblivion: {
		mood: -1,
		weight: 2,
		ages: [0, 0.8, 1.2],
		after: ['fire', 'uprising', 'quarrel'],
		kin: ['scholars', 'wizard', 'book'],
		where: (w) => [
			...w.folk(w.races.filter((r) => r.advances.length)),
			...w.things(
				'city',
				w.cities.filter((c) => c.advances.length)
			)
		],
		happen(tx, at) {
			const list = find(tx.s, at.ref!).advances as { name: string }[];
			const i = Math.floor(tx.random() * list.length);
			put(
				tx,
				at.ref!,
				'advances',
				list.filter((_, n) => n !== i)
			);
			return { what: list[i].name };
		}
	},
	discovery: {
		mood: 1,
		weight: 1,
		ages: [0.3, 1.6, 1.4],
		after: ['star', 'truce', 'harvest'],
		kin: ['scholars', 'wizard', 'book'],
		where: (w) => w.folk(w.races.filter((r) => r.advances.length < 60)),
		happen(tx, at) {
			const what = name(tx, 'advance');
			const list = tx.s.races[at.ref!.id].advances;
			put(tx, at.ref!, 'advances', [...list, { name: what, military: false, sea: false, terrain: null }]);
			return { what };
		}
	},
	temptation: {
		mood: -1,
		weight: 1,
		ages: [0, 1.2, 1.4],
		after: ['blight', 'star', 'discovery'],
		kin: ['sect', 'wizard', 'book'],
		where: (w) => [
			...w.folk(w.races.filter((r) => r.align > -3)),
			...w.things(
				'city',
				w.cities.filter((c) => c.align > -3)
			),
			...w.things(
				'order',
				alive(w.s.orders).filter((o) => o.align > -3)
			)
		],
		happen(tx, at) {
			put(tx, at.ref!, 'align', find(tx.s, at.ref!).align - 1);
			tx.set(`swing.${at.ref!.id}`, -1);
			return {};
		}
	},
	theft: {
		mood: -1,
		weight: 1,
		ages: [0, 1, 1.4],
		after: ['star', 'temptation'],
		kin: ['spies', 'thief', 'jewel'],
		where: (w) =>
			alive(w.s.artifacts).flatMap((x): Spot[] => {
				if (x.place.t === 'hex') return [];
				const holder = find(w.s, x.place);
				if (!holder || holder.gone || (x.place.t === 'avatar' && !w.heroes.some((v) => v.id === holder.id))) return [];
				return [{ hex: holder.hex, hexes: [holder.hex], ref: { t: 'artifact', id: x.id }, other: x.place }];
			}),
		happen(tx, at, w) {
			const spots = w.m.terrain.flatMap((_, h) => {
				const d = w.far(h, at.hex);
				return d >= 3 && d <= 7 && w.livable(h) && !w.town(h) ? [h] : [];
			});
			const to = spots.length ? spots[Math.floor(tx.random() * spots.length)] : at.hex;
			moveArtifact(tx, at.ref!.id, { t: 'hex', id: to }, 'lost', find(tx.s, at.other!).name);
			return {};
		}
	},
	mutiny: {
		mood: -1,
		weight: 2,
		ages: [0, 1, 1.6],
		after: ['famine', 'quarrel', 'winter'],
		kin: ['knights', 'fighter', 'weapon'],
		where(w) {
			const busy = new Set(Object.values(w.s.battles).flatMap((b) => [...b.a, ...b.d]));
			return w.things(
				'army',
				alive(w.s.armies).filter((m) => m.state === 'ready' && !busy.has(m.id))
			);
		},
		happen(tx, at) {
			return { hits: [harm(tx, at.ref, [tx.s.armies[at.ref!.id].hex])] };
		}
	},
	curse: {
		mood: -1,
		weight: 1,
		ages: [0, 1.2, 1.4],
		after: ['star', 'theft', 'blight'],
		kin: ['sect', 'cleric', 'jewel'],
		where: (w) => w.things('avatar', w.heroes),
		happen: (tx, at) => mark(tx, at, false)
	},
	favour: {
		mood: 1,
		weight: 1,
		ages: [0, 1.2, 1.3],
		after: ['light', 'curse'],
		kin: ['knights', 'fighter', 'armour'],
		where: (w) => w.things('avatar', w.heroes),
		happen: (tx, at) => mark(tx, at, true)
	}
};
export const fateKeys = Object.keys(FATES);
