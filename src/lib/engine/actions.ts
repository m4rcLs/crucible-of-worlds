import * as C from './catalog.ts';
import { areaSteps, cost, costKey, total } from './cost.ts';
import { connected, distance, neighbours, reachable } from './hex.ts';
import {
	alive,
	cityAgent,
	cityAt,
	find,
	followers,
	hexesOf,
	leaning,
	livingAvatars,
	players,
	raceAgent,
	TABLE,
	trait
} from './query.ts';
import { need, Reject, Tx } from './tx.ts';
import type { Action, Advance, Army, Avatar, City, Condition, Game, Quality, Ref, SeatId } from './types.ts';
import { openVote } from './votes.ts';
import { startDuel } from './battle.ts';
import { drills } from './field.ts';
import { raise, refill } from './war.ts';
import { creators } from './gods.ts';
import { heir, seek } from './legacy.ts';
import { regrow } from './regions.ts';

export const text = (v: unknown, max: number): string =>
	typeof v === 'string'
		? v
				// eslint-disable-next-line no-control-regex
				.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
				.trim()
				.slice(0, max)
		: '';
export const nameOf = (v: unknown): string => {
	const n = text(v, 60).replace(/\s+/g, ' ');
	need(n, 'name');
	return n;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback?: T): T => {
	if (list.includes(v as T)) return v as T;
	need(fallback !== undefined, 'bad');
	return fallback;
};
const signed = (v: unknown, allowed: number[], fallback: number) =>
	allowed.includes(v as number) ? (v as number) : fallback;

function hexOk(s: Game, h: unknown): number {
	need(Number.isInteger(h) && (h as number) >= 0 && (h as number) < s.map!.terrain.length, 'hex');
	return h as number;
}
function areaOf(s: Game, a: Action): number[] {
	need(Array.isArray(a.hexes) && a.hexes.length > 0 && a.hexes.length <= 19, 'hexes');
	const hexes = [...new Set(a.hexes.map((h: unknown) => hexOk(s, h)))] as number[];
	const size = a.size ?? s.settings.map.area;
	need(
		areaSteps(s).some((x) => x.size === size),
		'size'
	);
	need(hexes.length <= size, 'tooMany', { max: size });
	need(connected(s.map!, hexes), 'connected');
	return hexes;
}
function thing<T>(s: Game, t: Ref['t'], id: unknown): T {
	const x = typeof id === 'string' ? find(s, { t, id }) : undefined;
	need(x && !x.gone, 'missing');
	return x as T;
}
function target(s: Game, r: any, allowed: Ref['t'][]): { ref: Ref; x: any } {
	need(r && allowed.includes(r.t), 'target');
	return { ref: { t: r.t, id: r.id }, x: thing(s, r.t, r.id) };
}
function condition(v: any): Condition {
	switch (v?.on) {
		case 'form':
			return { on: 'form', is: oneOf(v.is, C.forms) };
		case 'calling':
			return { on: 'calling', is: oneOf(v.is, C.callings) };
		case 'terrain':
			return { on: 'terrain', is: oneOf(v.is, C.terrains) };
		case 'climate':
			return { on: 'climate', is: oneOf(v.is, C.climates) };
		case 'attack':
		case 'defence':
		case 'lead':
			return { on: v.on };
	}
	return { on: 'always' };
}
const qualities = (v: unknown, max: number): Quality[] =>
	(Array.isArray(v) ? v : [])
		.slice(0, max)
		.map((q) => ({ name: text(q?.name, 60), when: condition(q?.when) }))
		.filter((q) => q.name);
const note = (a: Action) => ({
	...(text(a.story, 2000) ? { story: text(a.story, 2000) } : {}),
	...(text(a.reason, 200) ? { reason: text(a.reason, 200) } : {}),
	...(a.via ? { via: a.via } : {}),
	// The reason of an NPC god, as the key of a text in every language.
	...(typeof a.say === 'string' && /^[a-z]+_[a-z]+$/.test(a.say) ? { say: a.say } : {}),
	...(C.subjects.includes(a.subject) ? { subject: a.subject } : {}),
	...(a.refers ? { refers: a.refers } : {})
});
const put = (tx: Tx, ref: Ref, field: string, value: unknown) => tx.set(`${TABLE[ref.t]}.${ref.id}.${field}`, value);

/** Great deeds and victories raise an avatar's level, at most once per round. */
export function levelUp(tx: Tx, id: string | undefined | null) {
	const a = id ? tx.s.avatars[id] : undefined;
	if (!a || !tx.s.settings.rules.avatars || a.levelled === tx.s.round || a.level >= 10) return;
	tx.set(`avatars.${id}.level`, a.level + 1);
	tx.set(`avatars.${id}.levelled`, tx.s.round);
	tx.log('level', { name: a.name, level: a.level + 1, ref: { t: 'avatar', id } }, { seat: null });
}

/** An avatar acting for a cheap deed must be where it happens. */
function atPlace(s: Game, a: Action, hex: number | null, race: string | null) {
	if (!a.via) return;
	const v = s.avatars[a.via];
	const near = hex !== null && distance(s.map!, v.hex, hex) <= 1;
	need(near || (race && s.map!.owner[v.hex] === race), 'avatarFar', { name: v.name });
}

export function addRace(tx: Tx, seat: SeatId, a: Action, parent: string | null, silent = false): string {
	const s = tx.s;
	const hex = hexOk(s, a.hex);
	const name = nameOf(a.name);
	let kind = a.kind as string;
	let custom = '';
	const old = parent ? undefined : heir(s, a);
	need(old || !a.from, 'missing');
	if (old) {
		kind = old.kind;
		custom = old.custom;
	} else if (parent) {
		const p = s.races[parent];
		kind = p.kind;
		custom = p.custom;
		const land = hexesOf(s, parent);
		const far = Math.min(...(land.length ? land : [p.home]).map((h) => distance(s.map!, h, hex)));
		need(far <= s.settings.need.subrace, 'parentFar', { max: s.settings.need.subrace });
	} else if (kind === 'custom') {
		need(s.raceList.any || s.settings.races.custom, 'kindForbidden');
		custom = text(a.custom, 40);
		need(custom, 'kindName');
	} else {
		need(C.kinds.includes(kind as C.Kind), 'kind');
		need(s.raceList.any || (s.raceList.kinds[kind as C.Kind] ?? 'no') !== 'no', 'kindForbidden');
	}
	const id = tx.id('r');
	// Everyone who paid gets a sect within the new race.
	const givers: SeatId[] = a.givers ?? [];
	const creators = [seat, ...givers];
	tx.set(`races.${id}`, {
		id,
		name,
		desc: text(a.desc, 2000),
		gone: false,
		since: s.round,
		kind,
		custom,
		style: /^[a-z]{1,20}$/.test(a.style ?? '') ? a.style : 'world',
		parent,
		creators,
		align: signed(a.align, [-1, 0, 1], 0),
		home: hex,
		...(old ? { from: old.name } : {}),
		advances: [],
		relations: {}
	});
	const align = tx.s.races[id].align;
	if (old) tx.set(`before.things.${old.id}.taken`, id);
	if (!s.map!.owner[hex]) tx.set(`map.owner.${hex}`, id);
	for (const c of creators) {
		const o = tx.id('o');
		const own = c === seat ? text(a.sect, 60) : '';
		tx.set(`orders.${o}`, {
			id: o,
			name: own || `${name} ${s.lang === 'de' ? '– Kult von' : '– Cult of'} ${s.seats[c].name}`,
			desc: '',
			gone: false,
			since: s.round,
			race: id,
			by: c,
			kind: 'sect',
			religious: true,
			hex,
			align
		});
	}
	if (silent) return id;
	tx.log(parent ? 'subrace' : 'race', {
		name,
		kind,
		custom,
		parent: parent ? s.races[parent].name : undefined,
		...(old ? { from: old.name } : {}),
		with: givers.map((g) => s.seats[g].name),
		ref: { t: 'race', id },
		hex,
		...note(a)
	});
	if (a.via) {
		tx.set(`avatars.${a.via}.madeRace`, true);
		levelUp(tx, a.via);
	}
	return id;
}

function foundCity(tx: Tx, seat: SeatId, a: Action, race: string) {
	const s = tx.s;
	const hex = hexOk(s, a.hex);
	atPlace(s, a, hex, null);
	const owner = s.map!.owner[hex];
	need(!owner || owner === race, 'claimed', { name: s.races[owner ?? '']?.name });
	const land = hexesOf(s, race);
	need(
		!land.length || a.via || land.some((h) => distance(s.map!, h, hex) <= Math.max(1, s.settings.map.area)),
		'territoryFar'
	);
	need(!cityAt(s, hex), 'cityThere');
	const terrain = s.map!.terrain[hex];
	need(!C.noCity.includes(terrain) || text(a.reason, 200), 'needReason', { why: 'cityTerrain', terrain });
	const id = tx.id('c');
	const name = nameOf(a.name);
	tx.set(`cities.${id}`, {
		id,
		name,
		desc: text(a.desc, 2000),
		gone: false,
		since: s.round,
		hex,
		race,
		by: seat,
		align: s.races[race].align,
		level: 1,
		calmSince: s.round,
		grownBy: 0,
		buildings: [],
		advances: []
	});
	tx.set(`map.owner.${hex}`, race);
	tx.log('city', { name, race: s.races[race].name, terrain, hex, ref: { t: 'city', id }, ...note(a) });
	seek(tx, seat, hex, { t: 'city', id, name });
	levelUp(tx, a.via);
}

/** Extra rounds an army needs, and whether the way is possible at all. */
export function marchInfo(s: Game, army: Army, to: number) {
	const m = s.map!;
	const far = distance(m, army.hex, to);
	const x = s.settings;
	let extra = x.need.march > 0 ? Math.floor(Math.max(0, far - 1) / x.need.march) : 0;
	if (x.rules.hardMarch && trait(s, to, 'rough')) extra++;
	const byLand = reachable(m, army.hex, to, (h) => !trait(s, h, 'water') && !trait(s, h, 'impassable'));
	const sails = s.races[army.race]?.advances.some((v) => v.sea) || s.cities[army.home]?.advances.some((v) => v.sea);
	const why = trait(s, to, 'impassable') ? 'impassable' : !byLand && !sails ? 'sea' : null;
	const storm = !byLand && x.rules.harshClimate && (m.climate[to] === 'storm' || m.climate[army.hex] === 'storm');
	return { far, extra, why, storm };
}

export function enemiesAt(s: Game, seat: SeatId, army: Army, hex: number) {
	const armies = alive(s.armies).filter((x) => x.hex === hex && x.state === 'ready' && x.id !== army.id);
	const city = cityAt(s, hex);
	return {
		armies: armies.filter((x) => x.race !== army.race || x.by !== seat),
		city: city && city.level > 0 && city.race !== army.race ? city : undefined
	};
}

function march(tx: Tx, seat: SeatId, a: Action, army: Army) {
	const s = tx.s;
	const to = hexOk(s, a.to);
	need(army.state === 'ready', 'scattered', { name: army.name });
	const info = marchInfo(s, army, to);
	need(!info.storm, 'storm');
	need(!info.why || text(a.reason, 200), 'needReason', { why: info.why ?? '' });
	const foes = enemiesAt(s, seat, army, to);
	if (a.attack) {
		need(foes.armies.length || foes.city, 'noTarget');
		// The battle itself starts when the pending attack completes.
		return;
	}
	need(to !== army.hex, 'sameHex');
	tx.set(`armies.${army.id}.hex`, to);
	if (army.leader && s.avatars[army.leader]?.alive) tx.set(`avatars.${army.leader}.hex`, to);
	tx.log('march', { name: army.name, from: army.hex, hex: to, ref: { t: 'army', id: army.id }, ...note(a) });
}

function reform(tx: Tx, a: Action, ok: (x: Army) => boolean) {
	const army = thing<Army>(tx.s, 'army', a.army);
	need(ok(army), 'target');
	const troops = tx.s.settings.rules.orders ? refill(tx.s, army) : null;
	need(army.state === 'scattered' || troops, tx.s.settings.rules.orders ? 'notNeeded' : 'notScattered');
	const filled = army.state === 'ready';
	if (troops) tx.set(`armies.${army.id}.troops`, troops);
	tx.set(`armies.${army.id}.state`, 'ready');
	tx.log('reform', {
		name: army.name,
		...(filled ? { filled } : {}),
		hex: army.hex,
		ref: { t: 'army', id: army.id },
		...note(a)
	});
}

function makeArtifact(tx: Tx, seat: SeatId, a: Action, place: any, who: string, event = false) {
	const s = tx.s;
	const id = tx.id('x');
	const name = nameOf(a.name);
	tx.set(`artifacts.${id}`, {
		id,
		name,
		desc: text(a.desc, 2000),
		gone: false,
		since: s.round,
		kind: oneOf(a.artifactKind, C.artifactKinds, 'other'),
		by: seat,
		bonus: signed(a.bonus, [1, -1], 1),
		when: condition(a.when),
		place,
		equipped: false,
		history: [{ round: s.round, text: 'made', who }]
	});
	tx.log('artifact', { name, who, ref: { t: 'artifact', id }, ...(event ? { event } : {}), ...note(a) });
	levelUp(tx, a.via);
}

export function moveArtifact(tx: Tx, id: string, place: any, how: string, who: string) {
	const x = tx.s.artifacts[id];
	tx.set(`artifacts.${id}.place`, place);
	tx.set(`artifacts.${id}.equipped`, false);
	tx.set(`artifacts.${id}.history`, [...x.history, { round: tx.s.round, text: how, who }].slice(-50));
}

export function carried(s: Game, avatar: string) {
	return alive(s.artifacts).filter((x) => x.place.t === 'avatar' && x.place.id === avatar);
}

function commandCity(tx: Tx, seat: SeatId, a: Action) {
	const s = tx.s;
	const city = thing<City>(s, 'city', a.city);
	if (a.via) atPlace(s, a, city.hex, null);
	else need(!s.settings.need.city || cityAgent(s, seat, city), 'presenceCity', { name: city.name });
	need(city.level > 0 || a.task === 'grow' || a.task === 'other', 'ruined', { name: city.name });
	const ref = { t: 'city', id: city.id };
	switch (a.task) {
		case 'build': {
			const kind = oneOf(a.building, C.buildings, 'other');
			const name = text(a.name, 60);
			need(name || kind !== 'other', 'name');
			need(city.buildings.length < 40, 'full');
			tx.set(`cities.${city.id}.buildings`, [...city.buildings, { kind, name }]);
			tx.log('build', { city: city.name, building: kind, name, hex: city.hex, ref, ...note(a) });
			return;
		}
		case 'army': {
			// One army per city by command, plus one by each avatar (rulebook).
			const key = `army:${city.id}:${a.via ?? ''}`;
			need(tx.s.used.filter((u) => u === key).length < s.settings.limits.armies, 'armyLimit');
			tx.set('used', [...tx.s.used, key]);
			const id = tx.id('m');
			const name = nameOf(a.name);
			tx.set(`armies.${id}`, {
				id,
				name,
				desc: text(a.desc, 2000),
				gone: false,
				since: s.round,
				race: city.race,
				home: city.id,
				by: seat,
				hex: city.hex,
				align: s.races[city.race]?.align ?? 0,
				state: 'ready',
				leader: null,
				...(s.settings.rules.orders ? { troops: raise(s, city, city.race, a.troops) } : {})
			});
			tx.log('army', { name, city: city.name, hex: city.hex, ref: { t: 'army', id }, ...note(a) });
			return;
		}
		case 'grow': {
			need(s.settings.rules.citySize || city.level === 0, 'sizeOff');
			need(city.level < 4, 'cityMax');
			need(city.grownBy !== s.round, 'grownAlready');
			tx.set(`cities.${city.id}.level`, city.level + 1);
			tx.set(`cities.${city.id}.grownBy`, s.round);
			tx.log('grow', { name: city.name, level: city.level + 1, hex: city.hex, ref, ...note(a) });
			return;
		}
		case 'artifact':
			return makeArtifact(tx, seat, a, { t: 'city', id: city.id }, city.name);
		case 'reform':
			return reform(tx, a, (x) => x.home === city.id || x.race === city.race);
		case 'other':
			need(text(a.story, 2000), 'story');
			tx.log('cityDeed', { name: city.name, hex: city.hex, ref, ...note(a) });
			return;
	}
	throw new Reject('bad');
}

function commandRace(tx: Tx, seat: SeatId, a: Action) {
	const s = tx.s;
	const race = thing<Game['races'][string]>(s, 'race', a.race);
	if (!a.via) need(!s.settings.need.race || raceAgent(s, seat, race.id), 'presenceRace', { name: race.name });
	const ref = { t: 'race', id: race.id };
	switch (a.task) {
		case 'city':
			return foundCity(tx, seat, a, race.id);
		case 'settle': {
			const hexes = areaOf(s, { ...a, do: 'settle' });
			const own = new Set(hexesOf(s, race.id));
			const other = hexes.find((h) => s.map!.owner[h] && s.map!.owner[h] !== race.id);
			need(other === undefined, 'claimed', { name: s.races[s.map!.owner[other ?? 0] ?? '']?.name });
			need(!own.size || hexes.some((h) => own.has(h) || neighbours(s.map!, h).some((n) => own.has(n))), 'territoryFar');
			for (const h of hexes) tx.set(`map.owner.${h}`, race.id);
			tx.log('settle', { name: race.name, count: hexes.length, hex: hexes[0], hexes, ref, ...note(a) });
			return;
		}
		case 'war':
		case 'alliance':
		case 'peace': {
			const other = thing<Game['races'][string]>(s, 'race', a.other);
			need(other.id !== race.id, 'target');
			const before = race.relations[other.id];
			need(a.task === 'peace' ? before : before !== a.task, 'already');
			const value = a.task === 'peace' ? undefined : a.task;
			tx.set(`races.${race.id}.relations.${other.id}`, value);
			tx.set(`races.${other.id}.relations.${race.id}`, value);
			tx.log(a.task, { name: race.name, other: other.name, to: other.id, before, ref, ...note(a) });
			if (a.task === 'war' && before === 'alliance') suggest(tx, ref as Ref, -1, 'betrayal');
			if (a.task === 'alliance') suggest(tx, ref as Ref, 1, 'alliance');
			return;
		}
		case 'march': {
			const army = thing<Army>(s, 'army', a.army);
			need(army.race === race.id, 'target');
			return march(tx, seat, a, army);
		}
		case 'reform':
			return reform(tx, a, (x) => x.race === race.id);
		case 'other':
			need(text(a.story, 2000), 'story');
			tx.log('raceDeed', { name: race.name, hex: race.home, ref, ...note(a) });
			return;
	}
	throw new Reject('bad');
}

/** Proposes a free step in alignment after a deed. Nothing changes without confirmation. */
export function suggest(tx: Tx, ref: Ref, dir: 1 | -1, why: string) {
	const x = find(tx.s, ref);
	if (x && !x.gone) openVote(tx, { k: 'align', target: ref, dir, why }, null);
}

export function harm(tx: Tx, h: any, hexes: number[]) {
	const s = tx.s;
	const { ref, x } = target(s, h, ['city', 'army', 'avatar', 'order', 'race']);
	const inside =
		ref.t === 'race' ? hexes.some((i) => s.map!.owner[i] === ref.id) || hexes.includes(x.home) : hexes.includes(x.hex);
	need(inside, 'outside', { name: x.name });
	const out = { t: ref.t, id: ref.id, name: x.name, how: 'harm' };
	if (Number.isInteger(h.advance)) {
		need((ref.t === 'race' || ref.t === 'city') && x.advances[h.advance], 'target');
		out.how = 'advance';
		const lost: Advance = x.advances[h.advance];
		put(
			tx,
			ref,
			'advances',
			x.advances.filter((_: unknown, i: number) => i !== h.advance)
		);
		return { ...out, lost: lost.name };
	}
	if (h.erase) {
		need(ref.t !== 'avatar', 'target');
		erase(tx, ref);
		return { ...out, how: 'erase' };
	}
	switch (ref.t) {
		case 'city':
			if (h.ruin) {
				ruin(tx, x);
				out.how = 'ruin';
			} else {
				if (s.settings.rules.citySize) put(tx, ref, 'level', Math.max(1, x.level - 1));
				put(tx, ref, 'calmSince', s.round);
				const wall = x.buildings.findIndex((b: any) => b.kind === 'wall');
				if (wall >= 0)
					put(
						tx,
						ref,
						'buildings',
						x.buildings.filter((_: unknown, i: number) => i !== wall)
					);
			}
			break;
		case 'army':
			put(tx, ref, 'state', 'scattered');
			out.how = 'scattered';
			break;
		case 'avatar':
			slay(tx, ref.id);
			out.how = 'slain';
			break;
		case 'race':
			for (const i of hexes) if (s.map!.owner[i] === ref.id && !cityAt(s, i)) tx.set(`map.owner.${i}`, null);
			break;
	}
	return out;
}

export function slay(tx: Tx, id: string) {
	const v = tx.s.avatars[id];
	tx.set(`avatars.${id}.alive`, false);
	for (const m of alive(tx.s.armies)) if (m.leader === id) tx.set(`armies.${m.id}.leader`, null);
	for (const x of carried(tx.s, id)) moveArtifact(tx, x.id, { t: 'hex', id: v.hex }, 'lost', v.name);
}

export function ruin(tx: Tx, c: City) {
	tx.set(`cities.${c.id}.level`, 0);
	tx.set(`cities.${c.id}.buildings`, []);
	tx.set(`cities.${c.id}.calmSince`, tx.s.round);
}

export function erase(tx: Tx, ref: Ref) {
	const x = find(tx.s, ref);
	put(tx, ref, 'gone', true);
	const drop = (place: string) => {
		for (const f of alive(tx.s.artifacts))
			if (f.place.t === place && f.place.id === ref.id)
				moveArtifact(tx, f.id, { t: 'hex', id: x.hex ?? x.home }, 'lost', x.name);
	};
	if (ref.t === 'city') drop('city');
	if (ref.t === 'order') drop('order');
	if (ref.t === 'race') {
		for (const h of hexesOf(tx.s, ref.id)) tx.set(`map.owner.${h}`, null);
		for (const o of alive(tx.s.orders)) if (o.race === ref.id) erase(tx, { t: 'order', id: o.id });
		for (const m of alive(tx.s.armies)) if (m.race === ref.id) put(tx, { t: 'army', id: m.id }, 'gone', true);
		for (const c of alive(tx.s.cities)) if (c.race === ref.id) ruin(tx, c);
	}
}

const run: Record<string, (tx: Tx, seat: SeatId, a: Action) => void> = {
	shapeLand(tx, seat, a) {
		const s = tx.s;
		const hexes = areaOf(s, a);
		if (a.river) {
			for (let i = 1; i < hexes.length; i++) need(neighbours(s.map!, hexes[i - 1]).includes(hexes[i]), 'riverPath');
			const old = typeof a.extend === 'string' ? s.map!.rivers[a.extend] : undefined;
			if (old) {
				const end = old.hexes.at(-1)!;
				need(neighbours(s.map!, end).includes(hexes[0]), 'riverPath');
				tx.set(`map.rivers.${old.id}.hexes`, [...old.hexes, ...hexes]);
				tx.log('river', { name: old.name, longer: true, hex: hexes[0], ...note(a) });
				return;
			}
			need(hexes.length > 1, 'riverShort');
			const id = tx.id('v');
			tx.set(`map.rivers.${id}`, { id, name: text(a.name, 60), hexes });
			tx.log('river', { name: text(a.name, 60), hex: hexes[0], ...note(a) });
			return;
		}
		if (a.landmark) {
			const kind = oneOf(a.landmark, C.landmarks);
			const id = tx.id('p');
			const name = nameOf(a.name);
			tx.set(`map.places.${id}`, { id, name, kind, hexes: [hexes[0]], by: seat, region: false });
			tx.log('landmark', { name, kind, hex: hexes[0], ...note(a) });
			return;
		}
		const terrain = oneOf(a.terrain, C.terrains);
		need(s.lands.terrains[terrain], 'terrainForbidden', { terrain });
		const change = hexes.filter((h) => s.map!.terrain[h] !== terrain);
		need(change.length, 'nothing');
		need(!C.noCity.includes(terrain) || !change.some((h) => cityAt(s, h)) || text(a.reason, 200), 'needReason', {
			why: 'cityTerrain',
			terrain
		});
		for (const h of change) {
			tx.set(`map.terrain.${h}`, terrain);
			tx.set(`map.shaped.${h}`, seat);
		}
		regrow(tx, change, s.map!.terrain);
		tx.log('land', { terrain, count: change.length, hex: change[0], hexes: change, ...note(a) });
	},
	shapeClimate(tx, seat, a) {
		const s = tx.s;
		const climate = oneOf(a.climate, C.climates);
		need(s.lands.climates[climate], 'climateForbidden', { climate });
		const change = areaOf(s, a).filter((h) => s.map!.climate[h] !== climate);
		need(change.length, 'nothing');
		for (const h of change) {
			tx.set(`map.climate.${h}`, climate);
			tx.set(`map.shaped.${h}`, seat);
		}
		tx.log('climate', { climate, count: change.length, hex: change[0], hexes: change, ...note(a) });
	},
	alignLand(tx, seat, a) {
		const dir = signed(a.dir, [1, -1], 0);
		need(dir, 'bad');
		const hexes = areaOf(tx.s, a);
		once(
			tx,
			hexes.map((h) => `align:h${h}`)
		);
		for (const h of hexes) {
			tx.set(`map.align.${h}`, tx.s.map!.align[h] + dir);
			tx.set(`map.shaped.${h}`, seat);
		}
		tx.log('alignLand', { dir, count: hexes.length, hex: hexes[0], hexes, ...note(a) });
	},
	align(tx, _seat, a) {
		const dir = signed(a.dir, [1, -1], 0);
		need(dir, 'bad');
		const { ref, x } = target(tx.s, a.target, ['race', 'city', 'order', 'army', 'avatar']);
		if (a.via) {
			need(ref.t === 'city', 'target');
			atPlace(tx.s, a, x.hex, null);
		}
		// Its cities and orders move along, as one single deed.
		const along = a.whole && ref.t === 'race' && tx.s.settings.rules.wholePeople ? followers(tx.s, ref.id) : [];
		once(
			tx,
			[ref, ...along].map((r) => `align:${r.id}`)
		);
		const names = along.map((r) => {
			const y = find(tx.s, r);
			put(tx, r, 'align', y.align + dir);
			tx.set(`swing.${r.id}`, dir);
			return y.name;
		});
		put(tx, ref, 'align', x.align + dir);
		tx.log('align', {
			dir,
			name: x.name,
			kind: ref.t,
			value: x.align + dir,
			ref,
			hex: x.hex ?? x.home,
			...(names.length ? { along: names } : {}),
			...note(a)
		});
	},
	createRace(tx, seat, a) {
		if (a.via) {
			need(tx.s.settings.limits.avatarRace, 'deedOff');
			need(!tx.s.avatars[a.via].madeRace, 'raceOnce');
			atPlace(tx.s, a, hexOk(tx.s, a.hex), null);
		}
		const id = addRace(tx, seat, a, null);
		const race = tx.s.races[id];
		const free = tx.s.map!.owner[race.home] === race.id && !cityAt(tx.s, race.home);
		if (!tx.s.settings.rules.firstCity || !free) return;
		const city = { do: 'commandRace', hex: race.home, name: text(a.city, 60) || race.name, reason: a.reason };
		foundCity(tx, seat, city, race.id);
	},
	createSubrace(tx, seat, a) {
		addRace(tx, seat, a, thing<{ id: string }>(tx.s, 'race', a.parent).id);
	},
	commandRace,
	commandCity,
	advance(tx, _seat, a) {
		const { ref, x } = target(tx.s, a.target, ['race', 'city']);
		const name = nameOf(a.name);
		const table = [...alive(tx.s.races), ...alive(tx.s.cities)];
		const first = table.find((y) => y.advances.some((v) => v.name.toLowerCase() === name.toLowerCase()));
		need(!first, 'mastered', { name: first?.name });
		need(x.advances.length < 60, 'full');
		const advance: Advance = {
			name,
			military: a.military === true,
			sea: a.sea === true,
			terrain: C.terrains.includes(a.terrain) ? a.terrain : null,
			...((drills as readonly string[]).includes(a.drill) ? { drill: a.drill } : {})
		};
		put(tx, ref, 'advances', [...x.advances, advance]);
		const field = a.field === 'craft' || a.field === 'lore' ? { field: a.field } : {};
		tx.log('advance', { name, who: x.name, ...field, ref, hex: x.hex ?? x.home, ...note(a) });
	},
	event(tx, seat, a) {
		const s = tx.s;
		const { ref, x } = target(s, a.target, ['race', 'city', 'order', 'avatar']);
		const base = { name: x.name, ref, hex: x.hex ?? x.home, ...note(a) };
		switch (a.task) {
			case 'align': {
				const dir = signed(a.dir, [1, -1], 0);
				need(dir, 'bad');
				put(tx, ref, 'align', x.align + dir);
				tx.log('eventAlign', { ...base, dir });
				return;
			}
			case 'mark': {
				need(ref.t === 'avatar', 'target');
				const mark = { name: nameOf(a.name), good: a.good !== false, until: 0 };
				put(tx, ref, 'marks', [...x.marks, mark].slice(-12));
				tx.log('eventMark', { ...base, mark: mark.name, good: mark.good });
				return;
			}
			case 'size': {
				need(ref.t === 'city' && s.settings.rules.citySize, 'target');
				const dir = signed(a.dir, [1, -1], 1);
				const level = Math.min(4, Math.max(1, x.level + dir));
				need(level !== x.level && x.level > 0, 'nothing');
				put(tx, ref, 'level', level);
				put(tx, ref, 'calmSince', s.round);
				tx.log('eventSize', { ...base, dir, level });
				return;
			}
			case 'artifact': {
				const place =
					ref.t === 'race' ? { t: 'hex', id: x.home } : { t: ref.t as 'city' | 'order' | 'avatar', id: ref.id };
				return makeArtifact(tx, seat, a, place, x.name, true);
			}
		}
		need(base.story, 'story');
		tx.log('event', base);
	},
	createOrder(tx, seat, a) {
		const s = tx.s;
		const race = thing<Game['races'][string]>(s, 'race', a.race);
		const city = a.city ? thing<City>(s, 'city', a.city) : null;
		need(!city || city.race === race.id, 'target');
		const hex = city?.hex ?? (a.hex === undefined ? race.home : hexOk(s, a.hex));
		need(s.map!.owner[hex] === race.id || hex === race.home, 'notTerritory', { name: race.name });
		atPlace(s, a, hex, race.id);
		const kind = oneOf(a.kind, C.orderKinds, 'other');
		const id = tx.id('o');
		const name = nameOf(a.name);
		tx.set(`orders.${id}`, {
			id,
			name,
			desc: text(a.desc, 2000),
			gone: false,
			since: s.round,
			race: race.id,
			by: seat,
			kind,
			religious: a.religious === true || kind === 'sect',
			hex,
			align: race.align
		});
		tx.log('order', { name, race: race.name, kind, hex, ref: { t: 'order', id }, ...note(a) });
		levelUp(tx, a.via);
	},
	commandOrder(tx, seat, a) {
		const s = tx.s;
		const o = thing<Game['orders'][string]>(s, 'order', a.order);
		atPlace(s, a, o.hex, o.race);
		if (a.task === 'march') {
			const army = thing<Army>(s, 'army', a.army);
			need(army.race === o.race, 'target');
			return march(tx, seat, a, army);
		}
		if (a.task === 'move') {
			const to = hexOk(s, a.to);
			tx.set(`orders.${o.id}.hex`, to);
			tx.log('orderMove', { name: o.name, hex: to, ref: { t: 'order', id: o.id }, ...note(a) });
			return;
		}
		need(text(a.story, 2000), 'story');
		tx.log('orderDeed', { name: o.name, hex: o.hex, ref: { t: 'order', id: o.id }, ...note(a) });
	},
	createAvatar(tx, seat, a) {
		const s = tx.s;
		const stats = s.settings.rules.avatars;
		const hex = hexOk(s, a.hex);
		const race = a.race ? thing<{ id: string }>(s, 'race', a.race).id : null;
		const order = a.order ? thing<{ id: string }>(s, 'order', a.order).id : null;
		const tier = stats ? oneOf(a.tier, C.tiers, 'heroic') : 'heroic';
		if (tier === 'titanic') need(!livingAvatars(s).some((x) => x.by === seat && x.tier === 'titanic'), 'oneTitan');
		const strengths = qualities(a.strengths, C.TIER[tier].strengths);
		const weaknesses = qualities(a.weaknesses, 4);
		if (stats) need(weaknesses.length >= C.TIER[tier].weaknesses, 'weakness', { min: C.TIER[tier].weaknesses });
		const id = tx.id('a');
		const name = nameOf(a.name);
		const avatar: Avatar = {
			id,
			name,
			epithet: text(a.epithet, 80),
			desc: text(a.desc, 2000),
			gone: false,
			since: s.round,
			by: seat,
			hex,
			race,
			order,
			form: oneOf(a.form, C.forms, 'mortal'),
			calling: oneOf(a.calling, C.callings, 'fighter'),
			tier,
			level: C.TIER[tier].level,
			levelled: 0,
			align: signed(a.align, [-2, 0, 2], 0),
			strengths,
			weaknesses,
			marks: [],
			alive: true,
			madeRace: false
		};
		tx.set(`avatars.${id}`, avatar);
		tx.log('avatar', { name, epithet: avatar.epithet, tier, hex, ref: { t: 'avatar', id }, ...note(a) });
	},
	commandAvatar(tx, seat, a) {
		const s = tx.s;
		const v = thing<Avatar>(s, 'avatar', a.avatar);
		need(v.alive, 'dead', { name: v.name });
		need(s.deeds[v.id] !== 'immortal', 'deedDone', { name: v.name });
		tx.set(`deeds.${v.id}`, 'mortal');
		const ref = { t: 'avatar', id: v.id };
		switch (a.task) {
			case 'move': {
				const to = hexOk(s, a.to);
				need(to !== v.hex, 'sameHex');
				tx.set(`avatars.${v.id}.hex`, to);
				tx.log('avatarMove', { name: v.name, hex: to, ref, ...note(a) });
				seek(tx, seat, to, { t: 'avatar', id: v.id, name: v.name });
				return;
			}
			case 'lead': {
				const army = a.army ? thing<Army>(s, 'army', a.army) : null;
				need(!army || v.tier !== 'titanic', 'titanArmy');
				need(!army || distance(s.map!, army.hex, v.hex) <= 1, 'avatarFar', { name: v.name });
				for (const m of alive(s.armies)) if (m.leader === v.id) tx.set(`armies.${m.id}.leader`, null);
				if (army) {
					tx.set(`armies.${army.id}.leader`, v.id);
					tx.set(`avatars.${v.id}.hex`, army.hex);
				}
				tx.log(army ? 'lead' : 'leadEnd', { name: v.name, army: army?.name, hex: army?.hex ?? v.hex, ref });
				return;
			}
			case 'march': {
				const army = thing<Army>(s, 'army', a.army);
				need(army.leader === v.id, 'notLeading', { name: v.name });
				return march(tx, seat, a, army);
			}
			case 'take': {
				const x = thing<Game['artifacts'][string]>(s, 'artifact', a.artifact);
				const here =
					(x.place.t === 'hex' && x.place.id === v.hex) ||
					(x.place.t === 'city' && s.cities[x.place.id]?.hex === v.hex && s.cities[x.place.id].race === v.race) ||
					(x.place.t === 'order' && x.place.id === v.order) ||
					(x.place.t === 'avatar' && s.avatars[x.place.id]?.by === seat && s.avatars[x.place.id].hex === v.hex);
				need(here, 'notHere', { name: x.name });
				moveArtifact(tx, x.id, { t: 'avatar', id: v.id }, 'taken', v.name);
				tx.log('take', { name: v.name, artifact: x.name, hex: v.hex, ref: { t: 'artifact', id: x.id }, ...note(a) });
				return;
			}
			case 'give': {
				const x = thing<Game['artifacts'][string]>(s, 'artifact', a.artifact);
				need(x.place.t === 'avatar' && x.place.id === v.id, 'notHere', { name: x.name });
				const city = cityAt(s, v.hex);
				moveArtifact(
					tx,
					x.id,
					city ? { t: 'city', id: city.id } : { t: 'hex', id: v.hex },
					'left',
					city?.name ?? v.name
				);
				tx.log('give', { name: v.name, artifact: x.name, hex: v.hex, ref: { t: 'artifact', id: x.id }, ...note(a) });
				return;
			}
			case 'challenge': {
				need(s.settings.rules.avatars, 'statsOff');
				const foe = thing<Avatar>(s, 'avatar', a.foe);
				need(foe.alive && foe.id !== v.id, 'target');
				need(distance(s.map!, foe.hex, v.hex) <= 1, 'avatarFar', { name: foe.name });
				need(
					!Object.values(s.battles).some(
						(b) => b.kind === 'duel' && [...b.a, ...b.d].some((i) => i === v.id || i === foe.id)
					),
					'inDuel'
				);
				const battle = startDuel(tx, seat, v, foe);
				tx.log('challenge', { name: v.name, foe: foe.name, hex: foe.hex, ref, battle, ...note(a) });
				return;
			}
		}
		need(text(a.story, 2000), 'story');
		tx.log('avatarDeed', { name: v.name, hex: v.hex, ref, ...note(a) });
	},
	resurrect(tx, seat, a) {
		const v = thing<Avatar>(tx.s, 'avatar', a.avatar);
		need(!v.alive, 'notDead', { name: v.name });
		need(v.by === seat, 'creatorOnly');
		tx.set(`avatars.${v.id}.alive`, true);
		tx.set(`avatars.${v.id}.marks`, []);
		if (tx.s.settings.rules.avatars)
			tx.set(`avatars.${v.id}.level`, Math.max(1, v.level - tx.s.settings.extra.resurrectLevel));
		if (a.hex !== undefined) tx.set(`avatars.${v.id}.hex`, hexOk(tx.s, a.hex));
		tx.log('resurrect', { name: v.name, hex: tx.s.avatars[v.id].hex, ref: { t: 'avatar', id: v.id }, ...note(a) });
	},
	catastrophe(tx, seat, a) {
		const s = tx.s;
		const hexes = areaOf(s, a);
		const name = nameOf(a.name);
		const terrain = a.terrain ? oneOf(a.terrain, C.terrains) : null;
		const climate = a.climate ? oneOf(a.climate, C.climates) : null;
		need(!terrain || s.lands.terrains[terrain], 'terrainForbidden', { terrain });
		need(!climate || s.lands.climates[climate], 'climateForbidden', { climate });
		const hits = (Array.isArray(a.hits) ? a.hits : []).slice(0, 20).map((h: any) => harm(tx, h, hexes));
		for (const h of hexes) {
			if (terrain) tx.set(`map.terrain.${h}`, terrain);
			if (climate) tx.set(`map.climate.${h}`, climate);
			if (terrain || climate) tx.set(`map.shaped.${h}`, seat);
		}
		if (terrain) regrow(tx, hexes, s.map!.terrain);
		need(terrain || climate || hits.length || text(a.story, 2000), 'nothing');
		tx.log('catastrophe', { name, terrain, climate, hits, count: hexes.length, hex: hexes[0], hexes, ...note(a) });
	}
};
export const actionKeys = Object.keys(run);

/** Purify and corrupt work once per target and turn. */
function once(tx: Tx, keys: string[]) {
	if (!tx.s.settings.limits.alignOnce) return;
	need(!keys.some((k) => tx.s.used.includes(k)), 'onceTurn');
	tx.set('used', [...tx.s.used, ...keys]);
}

const immortal = (a: Action): boolean =>
	a.do === 'commandCity' ||
	a.do === 'createOrder' ||
	a.do === 'commandOrder' ||
	a.do === 'createRace' ||
	(a.do === 'commandRace' && a.task === 'city') ||
	(a.do === 'align' && a.target?.t === 'city');

function checkAgent(tx: Tx, a: Action) {
	if (!a.via) return;
	const v = thing<Avatar>(tx.s, 'avatar', a.via);
	need(immortal(a), 'notDeed');
	need(v.alive, 'dead', { name: v.name });
	const key = `deed:${v.id}`;
	need(tx.s.deeds[v.id] !== 'mortal', 'deedMortal', { name: v.name });
	need(tx.s.used.filter((u) => u === key).length < tx.s.settings.limits.deeds, 'deedDone', { name: v.name });
	tx.set('used', [...tx.s.used, key]);
	tx.set(`deeds.${v.id}`, 'immortal');
}

/** Rounds until an action takes effect. */
export function duration(s: Game, a: Action): number {
	const d = s.settings.durations;
	const army = typeof a.army === 'string' && a.task === 'march' ? s.armies[a.army] : undefined;
	const way = army && Number.isInteger(a.to) ? marchInfo(s, army, a.to).extra : 0;
	return (a.attack && army ? Math.max(d.attack, s.settings.limits.attackMin) : (d[costKey(a)] ?? 0)) + way;
}

/** Carries out the effect of an action. Payment and turn order are checked elsewhere. */
export function perform(tx: Tx, seat: SeatId, a: Action) {
	need(Object.hasOwn(run, a?.do ?? ''), 'bad');
	checkAgent(tx, a);
	if (a.refers) a = { ...a, refers: reference(tx.s, seat, a.refers) };
	tx.action = { seat, a };
	run[a.do](tx, seat, a);
	tx.action = null;
}

/** A story can point to something another player has created. */
function reference(s: Game, seat: SeatId, r: any) {
	const x = r?.t === 'place' && typeof r.id === 'string' ? s.map!.places[r.id] : find(s, r);
	const by = x ? creators(s, r) : [];
	need(x && by.some((y) => y && y !== seat) && !by.includes(seat), 'refers');
	return { t: r.t, id: r.id, name: x.name };
}

/** Pays, using what others have pledged for a new race first. */
export function pay(tx: Tx, seat: SeatId, a: Action): { price: number; givers: SeatId[] } {
	const price = total(cost(tx.s, seat, a));
	let rest = price;
	const from: Record<SeatId, number> = {};
	if ((a.do === 'createRace' || a.do === 'createSubrace') && !a.via) {
		for (const p of players(tx.s)) {
			if (p.id === seat || p.pledge?.to !== seat || !a.pool?.[p.id]) continue;
			const part = Math.min(rest, p.pledge.amount, p.power);
			if (part > 0) from[p.id] = part;
			rest -= Math.max(0, part);
		}
	}
	const own = tx.s.seats[seat].power;
	need(own >= rest, 'power', { need: rest, have: own });
	from[seat] = rest;
	const key = costKey(a);
	for (const [id, part] of Object.entries(from)) {
		const p = tx.s.seats[id];
		tx.set(`seats.${id}.power`, p.power - part);
		tx.set(`seats.${id}.spent.${key}`, (p.spent[key] ?? 0) + part);
		if (id !== seat) tx.set(`seats.${id}.pledge`, null);
	}
	return { price, givers: Object.keys(from).filter((x) => x !== seat) };
}

export { leaning };
