import { describe, expect, test } from 'vitest';
import { FATES, fateKeys, Lay } from './fates.ts';
import { elsewhere, foretell, struck, tension, TELLERS } from './director.ts';
import { Tx } from './tx.ts';
import { alive, evolve, find, type Game, type GameEvent } from './index.ts';
import { Table } from './testing/table.ts';

const ON: [string, unknown][] = [['turns.director', 'gambler']];
const world = (settings: [string, unknown][] = [], names = ['a', 'b', 'c'], seed = 1) =>
	new Table(seed, names).begin([['map.w', 24], ['map.h', 16], ...ON, ...settings], { land: 60 });

/** Changes the world directly, as events do. */
function patch(t: Table, ...p: [string, unknown][]) {
	const e = { seq: t.events.length + 1, cmd: t.events.length + 1, v: 1, type: 'change', seat: null, at: 0 };
	const event = { ...e, age: 0, round: 0, year: 0, data: {}, p } as GameEvent;
	t.events.push(event);
	t.state = evolve(t.state, event);
}
/** A world with two peoples of different gods, each with land, cities, an army, a hero, an advance and an artifact. */
function peopled(settings: [string, unknown][] = []) {
	const t = world([['rules.citySize', true], ['rules.avatars', true], ['map.larger', true], ...settings]);
	const m = t.state.map!;
	const at = [5 * 24 + 5, 5 * 24 + 10];
	// Level ground, so that every step works.
	patch(t, ...m.terrain.flatMap((_, h): [string, unknown][] => (h % 24 < 18 ? [[`map.terrain.${h}`, 'grass']] : [])));
	['a', 'b'].forEach((seat, i) => {
		const run = (action: object) => {
			t.give(seat, 200);
			t.until(seat);
			t.give(seat, 200);
			t.must(seat, { do: 'act', action });
		};
		run({ do: 'createRace', kind: 'human', name: `People ${seat}`, hex: at[i] });
		const race = alive(t.state.races).at(-1)!.id;
		run({ do: 'commandRace', task: 'city', race, name: `Old ${seat}`, hex: at[i] });
		run({ do: 'commandRace', task: 'settle', race, hexes: [at[i] + 1, at[i] + 2, at[i] + 25] });
		run({ do: 'commandRace', task: 'city', race, name: `New ${seat}`, hex: at[i] + 2 });
		const city = alive(t.state.cities).at(-1)!.id;
		run({ do: 'commandCity', task: 'army', city, name: `Host ${seat}` });
		run({ do: 'commandCity', task: 'grow', city });
		run({ do: 'advance', target: { t: 'race', id: race }, name: `Art ${seat}` });
		run({ do: 'commandCity', task: 'artifact', city, name: `Ring ${seat}` });
		const none = { when: { on: 'always' } };
		const traits = { strengths: [{ name: 'x', ...none }], weaknesses: [{ name: 'y', ...none }] };
		run({ do: 'createAvatar', name: `Hero ${seat}`, hex: at[i], race, ...traits });
	});
	return t;
}
/** Announces a certain event at the first place it fits, for this round. */
function announce(t: Table, key: string, pick = (_: any) => true) {
	const f = FATES[key];
	const at = f.where(new Lay(t.state)).find(pick)!;
	expect(at, key).toBeDefined();
	const before = t.state.director ?? { quiet: 0, heat: 0, told: 0, last: [], omen: null };
	const name = (at.ref && find(t.state, at.ref)?.name) ?? '';
	const more = { name, with: '', place: { k: 'wild', at: 'c' }, paid: {}, moved: null, use: null };
	const omen = { id: 'w1', key, round: t.state.round, mood: f.mood, weight: f.weight, ...at, ...more };
	patch(t, ['director', { ...before, omen: { ...omen, prevent: 4, redirect: 3 } }]);
	return at;
}
const last = (t: Table, type: string) => t.events.findLast((e) => e.type === type);

describe('when something happens', () => {
	test('nothing without a Director', () => {
		const t = world([['turns.director', 'off']]);
		for (let i = 0; i < 8; i++) t.nextRound();
		expect(t.state.director).toBeNull();
		expect(t.events.some((e) => e.type.startsWith('omen'))).toBe(false);
	});
	test('two calm rounds in every age, and after three quiet ones it is certain', () => {
		for (const who of Object.keys(TELLERS))
			for (let seed = 1; seed < 6; seed++) {
				const t = world([['turns.director', who]], ['a', 'b'], seed);
				let quiet = 0;
				for (let i = 0; i < 9; i++) {
					if (t.state.director!.omen) {
						expect(t.state.ageRound).toBeGreaterThan(2);
						quiet = 0;
					} else expect(++quiet).toBeLessThanOrEqual(3);
					t.nextRound();
				}
			}
	});
	test('the choice of a storyteller is checked, and the rulebook knows none', () => {
		const t = new Table(1);
		expect(t.state.settings.turns.director).toBe('off');
		expect(t.send('a', { do: 'setting', path: 'turns.director', value: 'gardener' }).ok).toBe(true);
		expect(t.send('a', { do: 'setting', path: 'turns.director', value: 'tyrant' }).ok).toBe(false);
	});
	test('worlds from before the Director go on without one, and with one if the group wants it', () => {
		const t = world([['turns.director', 'off']]);
		const old = structuredClone(t.state) as any;
		delete old.director;
		delete old.settings.turns.director;
		t.state = old;
		t.nextRound();
		expect(t.state.director).toBeUndefined();
		t.nextRound();
		patch(t, ['settings.turns.director', 'gambler']);
		t.nextRound();
		expect(t.state.director).toMatchObject({ omen: expect.anything() });
	});
	test('wars and catastrophes make the world tense, and rest calms it', () => {
		const t = peopled();
		patch(t, ['director', { quiet: 0, heat: 0, told: 0, last: [], omen: null }]);
		const [x, y] = alive(t.state.races);
		t.until('a');
		t.give('a', 50);
		t.must('a', { do: 'act', action: { do: 'commandRace', task: 'war', race: x.id, other: y.id } });
		expect(tension(t.state)).toBe(3);
		const calm = structuredClone(t.state);
		for (const r of Object.values(calm.races)) r.relations = {};
		expect(tension(calm)).toBe(2);
	});
	test('what was announced lately does not come again, even if it was prevented', () => {
		const t = world([], ['a', 'b'], 4);
		const keys: string[] = [];
		for (let i = 0; i < 30; i++) {
			const o = t.state.director!.omen;
			if (o) {
				keys.push(o.key);
				t.give('a', 20);
				t.must('a', { do: 'omen', how: 'prevent', amount: 20 });
			}
			t.nextRound();
		}
		expect(keys.length).toBeGreaterThan(8);
		keys.forEach((k, i) => expect(keys.slice(Math.max(0, i - 2), i)).not.toContain(k));
	});
	test('a bad event never strikes the same people or god twice in a row', () => {
		const t = peopled();
		const [mine] = alive(t.state.races);
		const seen = new Set<string>();
		for (let i = 0; i < 60; i++) {
			const past = { key: 'plague', mood: -1, weight: 1, round: 1, races: [mine.id], hit: [], seats: ['a'] };
			const state: Game = {
				...t.state,
				age: 2,
				ageRound: 5,
				director: { quiet: 3, heat: 0, told: 1, last: [past], omen: null }
			};
			const tx = new Tx(state, {
				seat: null,
				now: 0,
				seq: 1,
				d6: () => 3,
				random: t.random,
				invent: (k) => k
			});
			foretell(tx);
			const o = tx.s.director!.omen!;
			seen.add(o.key);
			if (o.mood >= 0) continue;
			expect(struck(tx.s, o).seats).not.toContain('a');
			expect(struck(tx.s, o).races).not.toContain(mine.id);
		}
		expect(seen.size).toBeGreaterThan(8);
	});
});

describe('what happens', () => {
	test.each(fateKeys)('%s changes the world, and the chronicle tells of it', (key) => {
		const t = peopled();
		const [x, y] = alive(t.state.races);
		const m = t.state.map!;
		const relate = (what: string) =>
			patch(t, [`races.${x.id}.relations.${y.id}`, what], [`races.${y.id}.relations.${x.id}`, what]);
		// What the world needs so that the event makes sense.
		if (key === 'truce') relate('war');
		if (key === 'rift') relate('alliance');
		if (key === 'resettled') patch(t, [`cities.${alive(t.state.cities)[1].id}.level`, 0]);
		if (key === 'fire') patch(t, ...[250, 251, 252, 274, 275, 227].map((h) => [`map.terrain.${h}`, 'forest'] as any));
		if (key === 'spring') patch(t, ...[250, 251, 252, 274, 275].map((h) => [`map.terrain.${h}`, 'desert'] as any));
		if (key === 'eruption') patch(t, ['map.terrain.250', 'mountains']);
		if (key === 'flood') patch(t, ['map.rivers.v1', { id: 'v1', name: '', hexes: [250, 251] }]);
		if (key === 'mild') patch(t, ...m.climate.map((_, h) => [`map.climate.${h}`, 'frost'] as any));
		if (key === 'island')
			patch(t, ...m.terrain.flatMap((_, h) => (h > 240 ? [[`map.terrain.${h}`, 'sea'] as any] : [])));
		announce(t, key);
		const before = t.state;
		const people = alive(before.races).length;
		t.nextRound();
		const e = last(t, 'omenEnd')!;
		expect(e?.data).toMatchObject({ key });
		expect(e.seat).toBeNull();
		expect(e.p.some(([path]) => !path.startsWith('director'))).toBe(true);
		expect(t.state.director!.last[0]).toMatchObject({ key, mood: FATES[key].mood });
		expect(alive(t.state.races).length).toBeGreaterThanOrEqual(people);
		// Everything the event leaves behind belongs to somebody, so that battles and pages can rely on it.
		for (const r of alive(t.state.races)) expect(r.creators.length).toBeGreaterThan(0);
		for (const c of alive(t.state.cities)) expect(t.state.seats[c.by]).toBeDefined();
	});
	test('land and climates the group does not want never come', () => {
		const t = peopled();
		const none = (o: object) => Object.fromEntries(Object.keys(o).map((k) => [k, k === 'grass' || k === 'temperate']));
		patch(t, [
			'lands',
			{ ...t.state.lands, terrains: none(t.state.lands.terrains), climates: none(t.state.lands.climates) }
		]);
		patch(t, ['map.terrain.250', 'mountains']);
		const w = new Lay(t.state);
		for (const key of ['drought', 'winter', 'storm', 'flood', 'eruption', 'quake'])
			expect(FATES[key].where(w), key).toEqual([]);
	});
	test('it comes to nothing if the world no longer fits, and nobody pays', () => {
		const t = peopled();
		const at = announce(t, 'curse');
		t.give('a', 10);
		t.must('a', { do: 'omen', how: 'prevent', amount: 2 });
		t.must('b', { do: 'omen', how: 'use', gift: 'order', name: 'Watchers' });
		const power = t.state.seats.b.power;
		patch(t, [`avatars.${at.ref!.id}.alive`, false]);
		const n = t.events.length;
		t.nextRound();
		expect(last(t, 'omenVoid')?.data.key).toBe('curse');
		const end = t.events.slice(n).find((e) => e.type === 'omenVoid')!;
		expect(end.p).toContainEqual(['seats.a.power', 10]);
		expect(end.p).toContainEqual(['seats.b.power', power + 3]);
		expect(alive(t.state.orders).some((o) => o.name === 'Watchers')).toBe(false);
	});
});

describe('answers', () => {
	test('several gods prevent it together, also outside their turn', () => {
		const t = peopled();
		announce(t, 'plague');
		for (const s of ['a', 'b', 'c']) t.give(s, 10);
		t.must('c', { do: 'omen', how: 'prevent', amount: 1 });
		t.must('b', { do: 'omen', how: 'use', gift: 'avatar', name: 'Healer', strength: 'Calm', weakness: 'Tired' });
		expect(t.state.seats.b.power).toBe(6);
		t.must('a', { do: 'omen', how: 'prevent', amount: 9 });
		// Nobody pays more than is missing, and whoever wanted to use it gets everything back.
		expect(['a', 'b', 'c'].map((s) => t.state.seats[s].power)).toEqual([7, 10, 9]);
		expect(t.state.director!.omen).toBeNull();
		expect(last(t, 'omenAverted')!.data.by).toEqual(['C', 'A']);
		expect(t.send('a', { do: 'omen', how: 'prevent', amount: 1 })).toMatchObject({ ok: false, code: 'omenGone' });
		t.nextRound();
		expect(last(t, 'omenEnd')).toBeUndefined();
	});
	test('what was not enough comes back and earns no bonus for low power', () => {
		const t = peopled();
		announce(t, 'plague');
		t.give('a', 7);
		t.must('a', { do: 'omen', how: 'prevent', amount: 3 });
		const spent = t.state.seats.a.spent.event!;
		t.until('a');
		t.must('a', { do: 'endTurn' });
		expect(t.events.findLast((e) => e.type === 'endTurn' && e.seat === 'a')!.data.bonus).toBe(0);
		t.nextRound();
		expect(last(t, 'omenEnd')!.p).toContainEqual(['seats.a.power', 7]);
		expect(t.state.seats.a.spent.event ?? 0).toBe(spent - 3);
	});
	test('it is redirected once, to a place where it can happen', () => {
		const t = peopled();
		const at = announce(t, 'plague');
		const [to] = elsewhere(t.state);
		expect(to.ref!.id).not.toBe(at.ref!.id);
		t.give('a', 5);
		t.must('a', { do: 'omen', how: 'redirect', hex: to.hex, ref: to.ref!.id });
		expect(t.state.seats.a.power).toBe(2);
		expect(t.state.director!.omen).toMatchObject({ hex: to.hex, moved: 'a', ref: to.ref });
		expect(elsewhere(t.state)).toEqual([]);
		expect(t.send('b', { do: 'omen', how: 'redirect', hex: at.hex })).toMatchObject({ ok: false, code: 'omenMoved' });
		t.nextRound();
		expect(last(t, 'omenEnd')!.data.ref).toEqual(to.ref);
	});
	test('it cannot be sent just anywhere', () => {
		const t = peopled();
		announce(t, 'drought');
		t.give('a', 9);
		expect(t.send('a', { do: 'omen', how: 'redirect', hex: 9999 })).toMatchObject({ ok: false, code: 'omenPlace' });
		const all = elsewhere(t.state);
		expect(all.length).toBeGreaterThan(1);
		for (const x of all) expect(x.hexes).not.toContain(t.state.director!.omen!.hex);
	});
	test.each(['avatar', 'order', 'artifact'] as const)('one god makes something of it: %s', (gift) => {
		const t = peopled();
		announce(t, 'plague');
		t.give('c', 5);
		const use = { do: 'omen', how: 'use', gift, name: 'New One', strength: 'S', weakness: 'W' };
		t.must('c', use);
		expect(t.send('b', use)).toMatchObject({ ok: false, code: 'omenUsed' });
		const table = ({ avatar: 'avatars', order: 'orders', artifact: 'artifacts' } as const)[gift];
		const made = () => Object.values(t.state[table] as Record<string, any>).find((x) => x.name === 'New One');
		expect(made()).toBeUndefined();
		t.nextRound();
		expect(made()).toMatchObject({ by: 'c' });
	});
	test('an order needs a people', () => {
		const t = world();
		announce(t, 'drought');
		t.give('a', 5);
		const use = { do: 'omen', how: 'use', gift: 'order', name: 'X' };
		expect(t.send('a', use)).toMatchObject({ ok: false, code: 'omenFolk' });
		expect(t.state.seats.a.power).toBe(5);
	});
	test('an answer in the own turn can be taken back, and one from outside ends that for the other', () => {
		const t = peopled();
		announce(t, 'drought');
		const now = t.turn;
		const other = t.state.order.find((x) => x !== now)!;
		for (const s of [now, other]) t.give(s, 9);
		t.must(now, { do: 'omen', how: 'prevent', amount: 1 });
		t.must(now, { do: 'undo' });
		expect(t.state.director!.omen!.paid).toEqual({});
		expect(t.state.seats[now].power).toBe(9);
		t.must(now, { do: 'omen', how: 'prevent', amount: 1 });
		t.must(other, { do: 'omen', how: 'prevent', amount: 1 });
		expect(t.send(now, { do: 'undo' })).toMatchObject({ ok: false, code: 'nothingUndo' });
	});
	test('it works for one god alone and when everyone plays at once', () => {
		for (const [names, together] of [
			[['a'], false],
			[['a', 'b'], true]
		] as const) {
			const t = world([['turns.together', together]], [...names]);
			for (let i = 0; i < 8 && !t.state.director!.omen; i++) t.nextRound();
			const o = t.state.director!.omen!;
			t.give('a', 20);
			t.must('a', { do: 'omen', how: 'prevent', amount: 20 });
			expect(t.state.seats.a.power).toBe(20 - o.prevent);
			t.nextRound();
			expect(t.state.phase).toBe('playing');
		}
	});
});
