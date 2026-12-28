import { describe, expect, it } from 'vitest';
import { area } from './hex.ts';
import { acting, activeSeat, cost, explain, seeded, total, turnOf, tryAction } from './index.ts';
import { Table } from './testing/table.ts';

const all: [string, unknown][] = [['turns.together', true]];
const rules = (...list: string[]): [string, unknown][] => list.map((k) => [`rules.${k}`, true]);
const land = (t: Table, i = 0, n = 0) => ({
	do: 'act',
	action: {
		do: 'shapeLand',
		terrain: ['hills', 'forest', 'swamp'][n],
		hexes: area(t.state.map!, t.landHexes()[i], 3),
		size: 3
	}
});
const open = (extra: [string, unknown][] = []) => {
	const t = new Table(3).begin([...all, ...extra]);
	for (const p of ['a', 'b', 'c']) t.give(p, 60);
	return t;
};

describe('everyone plays at once', () => {
	it('lets all act in any order and ends the round when all have finished', () => {
		const t = open();
		expect(acting(t.state)).toEqual(['a', 'b', 'c']);
		expect(t.state.rolls.a.start).toEqual([]);
		t.must('c', land(t, 0));
		t.must('a', land(t, 20, 1));
		t.must('c', land(t, 40, 2));
		t.must('c', { do: 'endTurn' });
		expect(acting(t.state)).toEqual(['a', 'b']);
		expect(t.send('c', land(t, 10))).toMatchObject({ ok: false, code: 'notYourTurn' });
		expect(t.send('c', { do: 'endTurn' })).toMatchObject({ ok: false });
		t.must('a', { do: 'endTurn' });
		expect(t.state.round).toBe(1);
		t.must('b', { do: 'endTurn' });
		expect(t.state.round).toBe(2);
		expect(acting(t.state)).toEqual(['a', 'b', 'c']);
		expect(t.state.acts).toEqual([]);
	});
	it('counts the limits of a turn for each player', () => {
		const t = open();
		t.must('a', { do: 'act', action: { do: 'createRace', kind: 'elf', name: 'Ilva', hex: t.landHexes()[0] } });
		const race = Object.keys(t.state.races)[0];
		const shift = (dir: number) => ({ do: 'act', action: { do: 'align', dir, target: { t: 'race', id: race } } });
		t.must('a', shift(1));
		t.must('b', shift(1));
		expect(t.state.races[race].align).toBe(2);
		expect(t.send('a', shift(1))).toMatchObject({ code: 'onceTurn' });
		expect(t.send('b', shift(-1))).toMatchObject({ code: 'onceTurn' });
		t.must('c', shift(-1));
		t.nextRound();
		t.must('a', shift(1));
	});
	it('undoes only until someone else has done something', () => {
		const t = open();
		const before = t.state;
		t.must('a', land(t));
		t.must('a', { do: 'undo' });
		expect(t.state).toEqual(before);
		t.must('a', land(t));
		t.must('b', land(t, 30));
		expect(t.send('a', { do: 'undo' })).toMatchObject({ code: 'nothingUndo' });
		t.must('b', { do: 'undo' });
		t.must('b', land(t, 30));
		// Even a wish would be lost, so it counts as well.
		t.must('c', { do: 'ageWish', on: true });
		expect(t.send('b', { do: 'undo' })).toMatchObject({ code: 'nothingUndo' });
		expect(t.state.ageWish).toEqual(['c']);
	});
	it('takes back by objection what others have built on', () => {
		const t = open();
		t.must('a', land(t));
		const { seq } = t.events.at(-1)!;
		t.must('b', land(t, 30));
		t.must('c', { do: 'propose', subject: { k: 'object', seq, reason: '' } });
		t.must('b', { do: 'vote', vote: Object.keys(t.state.votes)[0], yes: true });
		expect(t.state.seats.a.power).toBe(60);
		expect(acting(t.state)).toEqual(['a', 'b', 'c']);
	});
	it('lets someone go on who finished too early', () => {
		const t = open();
		t.give('a', 2);
		t.must('a', { do: 'endTurn' });
		expect(t.state.seats.a.low).toBe(1);
		t.must('a', { do: 'resume' });
		expect(t.state.seats.a.low).toBe(0);
		expect(acting(t.state)).toContain('a');
		t.must('a', { do: 'endTurn' });
		expect(t.state.seats.a.low).toBe(1);
		expect(t.send('b', { do: 'resume' })).toMatchObject({ code: 'notNow' });
	});
	it('goes on without players who are skipped, leave or run out of time', () => {
		const t = open([['turns.timer', 1]]);
		t.must('a', { do: 'skip', seat: 'b' });
		expect(t.send('a', { do: 'skip', seat: 'b' })).toMatchObject({ code: 'notNow' });
		t.must('a', { do: 'endTurn' });
		t.must('c', { do: 'leave' });
		expect(t.state.round).toBe(2);
		expect(acting(t.state)).toEqual(['a', 'b']);
		t.must('a', { do: 'endTurn' });
		t.now += 3_600_000;
		t.must(null, { do: 'timeout' });
		expect(t.state.round).toBe(3);
		t.must('a', { do: 'propose', subject: { k: 'skip', seat: 'b' } });
		expect(acting(t.state)).toEqual(['a']);
	});
	it('shows each player their own turn', () => {
		const t = open();
		t.must('b', land(t));
		expect(activeSeat(turnOf(t.state, 'a'))).toBe('a');
		expect(turnOf(t.state, 'a').undo).toEqual([]);
		expect(turnOf(t.state, 'b')).toBe(t.state);
		expect(tryAction(turnOf(t.state, 'a'), 'a', land(t, 30).action).ok).toBe(true);
		expect(explain(turnOf(t.state, 'c'), 'c').some((o) => o.can)).toBe(true);
		t.must('a', { do: 'endTurn' });
		expect(activeSeat(turnOf(t.state, 'a'))).toBe(null);
		expect(explain(turnOf(t.state, 'a'), 'a').some((o) => o.can)).toBe(false);
	});
	it('gives every player an objective and feeds the gods per turn', () => {
		const t = open(rules('goals', 'gods'));
		t.must('a', land(t));
		const fed = t.state.gods!.turn;
		t.must('b', land(t, 30));
		t.must('a', land(t, 45, 1));
		expect(t.state.parts.b.turn.some((n) => n > 0)).toBe(fed.some((n) => n > 0));
		expect(t.state.acts.map((a) => a.seat)).toEqual(['a', 'b', 'a']);
	});
	it('is chosen before the world begins', () => {
		const t = open();
		const subject = { k: 'setting', path: 'turns.together', value: false };
		expect(t.send('a', { do: 'propose', subject })).toMatchObject({ code: 'bad' });
	});
	it('stays in order through many random turns', () => {
		for (let seed = 1; seed <= 6; seed++) {
			const rnd = seeded(seed * 7);
			const pick = <T>(x: T[]): T => x[Math.floor(rnd() * x.length)];
			const t = new Table(seed).begin([...all, ...rules('goals', 'gods', 'firstCity', 'wholePeople')]);
			for (let i = 0; i < 250 && t.state.phase === 'playing'; i++) {
				if (t.state.stage === 'battles') {
					t.settle();
					continue;
				}
				const id = pick(acting(t.state));
				if (rnd() < 0.2) t.give(id, 60);
				const race = pick([...Object.keys(t.state.races), 'r0']);
				const before = turnOf(t.state, id);
				const r = t.send(id, {
					do: 'act',
					action: pick<any>([
						land(t, Math.floor(rnd() * 30), Math.floor(rnd() * 3)).action,
						{ do: 'createRace', kind: pick(['elf', 'human', 'dwarf']), name: `N${i}`, hex: pick(t.landHexes()) },
						{ do: 'align', dir: pick([1, -1]), whole: rnd() < 0.5, target: { t: 'race', id: race } },
						{ do: 'commandRace', race, task: 'city', name: `C${i}`, hex: pick(t.landHexes()) }
					])
				});
				if (r.ok && t.state.undo.length && rnd() < 0.3) {
					t.must(id, { do: 'undo' });
					const now = turnOf(t.state, id);
					expect({ ...now, parts: {}, undo: [] }).toEqual({ ...before, parts: {}, undo: [] });
				}
				if (rnd() < 0.2) t.must(id, { do: 'endTurn' });
				else if (rnd() < 0.05) t.send(pick(['a', 'b', 'c']), { do: 'resume' });
			}
			expect(t.state.round).toBeGreaterThan(5);
		}
	});
});

describe('a people begins with a city', () => {
	const race = (t: Table, more = {}) => ({
		do: 'act',
		action: { do: 'createRace', kind: 'elf', name: 'Ilva', hex: t.landHexes()[5], ...more }
	});
	const start = (...list: string[]) => {
		const t = new Table(3).begin(rules(...list));
		t.give(t.turn, 60);
		return t;
	};
	it('of the lowest level, at no extra price', () => {
		const t = start('firstCity', 'citySize');
		const who = t.turn;
		t.must(who, race(t, { city: 'Sildor' }));
		const [city] = Object.values(t.state.cities);
		expect(city).toMatchObject({ name: 'Sildor', level: 1, hex: t.landHexes()[5], by: who });
		expect(t.state.seats[who].power).toBe(60 - 22);
		t.must(who, { do: 'undo' });
		expect(t.state.cities).toEqual({});
	});
	it('named after the people if nobody says otherwise', () => {
		const t = start('firstCity');
		t.must(t.turn, race(t));
		expect(Object.values(t.state.cities)[0].name).toBe('Ilva');
	});
	it('only with the rule, and not for a part of a people', () => {
		const t = start();
		t.must(t.turn, race(t));
		expect(t.state.cities).toEqual({});
		const u = start('firstCity');
		u.must(u.turn, race(u));
		u.give(u.turn, 60);
		const parent = Object.keys(u.state.races)[0];
		u.must(u.turn, { do: 'act', action: { do: 'createSubrace', parent, name: 'Wood', hex: u.landHexes()[5] } });
		expect(Object.keys(u.state.cities)).toHaveLength(1);
	});
});

describe('a whole people changes', () => {
	const start = (on = true) => {
		const t = new Table(3).begin(on ? rules('wholePeople') : []);
		const who = t.turn;
		t.give(who, 200);
		const hex = t.landHexes()[5];
		t.must(who, { do: 'act', action: { do: 'createRace', kind: 'elf', name: 'Ilva', hex } });
		const race = Object.keys(t.state.races)[0];
		t.must(who, { do: 'act', action: { do: 'commandRace', race, task: 'city', name: 'Sildor', hex } });
		const action = { do: 'align', dir: -1, whole: true, target: { t: 'race' as const, id: race } };
		return { t, who, race, action };
	};
	it('with its cities and orders, for one power each', () => {
		const { t, who, race, action } = start();
		expect(cost(t.state, who, action)).toMatchObject([{ value: 4 }, { key: 'followers', value: 2 }]);
		// In the Third Age this is 5 instead of 7.
		expect(total(cost({ ...t.state, age: 2 }, who, action))).toBe(5);
		t.must(who, { do: 'act', action });
		expect(t.state.races[race].align).toBe(-1);
		expect(Object.values(t.state.cities)[0].align).toBe(-1);
		expect(Object.values(t.state.orders)[0].align).toBe(-1);
		const city = { t: 'city', id: Object.keys(t.state.cities)[0] };
		expect(t.send(who, { do: 'act', action: { do: 'align', dir: -1, target: city } })).toMatchObject({
			code: 'onceTurn'
		});
	});
	it('leaves out what has already moved in this turn', () => {
		const { t, who, action } = start();
		const city = Object.keys(t.state.cities)[0];
		t.must(who, { do: 'act', action: { do: 'align', dir: 1, target: { t: 'city', id: city } } });
		expect(cost(t.state, who, action)[1].value).toBe(1);
		t.must(who, { do: 'act', action });
		expect(t.state.cities[city].align).toBe(1);
	});
	it('costs three more at most, and nothing changes without the rule', () => {
		const { t, who, race, action } = start();
		const orders = Object.fromEntries(
			[1, 2, 3, 4, 5].map((n) => [`o9${n}`, { ...Object.values(t.state.orders)[0], id: `o9${n}` }])
		);
		expect(cost({ ...t.state, orders }, who, action)[1]).toMatchObject({ value: 3, params: { n: 6 } });
		const off = start(false);
		expect(cost(off.t.state, off.who, off.action)).toHaveLength(1);
		off.t.must(off.who, { do: 'act', action: off.action });
		expect(Object.values(off.t.state.cities)[0].align).toBe(0);
		expect(race).toBeTruthy();
	});
});
