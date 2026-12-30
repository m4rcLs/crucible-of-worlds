import { describe, expect, test } from 'vitest';
import { known, type LogEntry } from '../shared.ts';
import { sentence } from '../content/chronicle.ts';
import { mend, mended, resting } from './index.ts';
import { tally } from './tally.ts';
import { Table } from './testing/table.ts';
import { voided } from './tx.ts';

/** Three gods at one device: "a" leads and records, "sbbbb" and "scccc" only sit at the table. */
function paper(...values: [string, unknown][]) {
	const t = new Table(3, ['a']);
	t.must('a', { do: 'paper', on: true });
	t.must('a', { do: 'player', id: 'sbbbb', name: 'Ben' });
	t.must('a', { do: 'player', id: 'scccc', name: 'Cleo' });
	if (values.length) t.must('a', { do: 'setting', values });
	t.must('a', { do: 'begin' });
	return t;
}
const eyes = (a: number[], b: number[], c: number[]) => ({
	a: { dice: a, start: [[6, 6]] },
	sbbbb: { dice: b, start: [[3, 3]] },
	scccc: { dice: c, start: [[1, 1]] }
});
const roll = (t: Table, a = [6, 4], b = [3, 3], c = [1, 1]) => t.must('a', { do: 'dice', rolls: eyes(a, b, c) });
/** The chronicle as readers see it. */
const log = (t: Table): LogEntry[] => {
	const gone = voided(t.events);
	return mended(t.events.filter((e) => !gone.has(e.seq) && known(e)));
};
const lines = (t: Table) => log(t).map((e) => sentence(e, t.state, 'en'));
const deed = (t: Table, key: string, more: object = {}) => {
	const seq = t.events.length + 1;
	t.must('a', { do: 'deed', key, ...more });
	return seq;
};
const race = (t: Table, name: string) => Object.values(t.state.races).find((r) => r.name === name)!;

describe('a companion world', () => {
	test('begins without a map and waits for the dice', () => {
		const t = paper();
		expect(t.state.phase).toBe('playing');
		expect(t.state.map).toBeNull();
		expect(resting(t.state)).toBe(true);
		expect(t.state.round).toBe(0);
	});
	test('takes over the dice from the table and works out power and order', () => {
		const t = paper();
		t.must('a', { do: 'dice', rolls: { ...eyes([6, 4], [3, 3], [1, 1]), a: { dice: [6, 4], start: [[1, 2]] } } });
		expect(t.state.order).toEqual(['sbbbb', 'a', 'scccc']);
		expect([t.state.seats.a.power, t.state.seats.sbbbb.power]).toEqual([10, 6]);
		expect(t.state.round).toBe(1);
		expect(t.send('a', { do: 'dice' })).toMatchObject({ ok: false, code: 'notNow' });
	});
	test('rolls what the group has not rolled, and again for those who tie', () => {
		const t = paper();
		t.dice = [2, 5, 4, 4, 1, 1];
		t.must('a', {
			do: 'dice',
			rolls: {
				a: { dice: [null, 3], start: [[4, 4]] },
				sbbbb: { dice: [1, 1], start: [[4, 4]] },
				scccc: { dice: [1, null], start: [[2, 1]] }
			}
		});
		expect(t.state.rolls.a.dice).toEqual([2, 3]);
		expect(t.state.rolls.scccc.dice).toEqual([1, 5]);
		expect(t.state.rolls.a.start).toEqual([
			[4, 4],
			[4, 4]
		]);
		expect(t.state.order).toEqual(['a', 'sbbbb', 'scccc']);
	});
	test('gives the bonus for little power and counts the years', () => {
		const t = paper();
		roll(t);
		for (let i = 0; i < 3; i++) t.must('a', { do: 'endTurn' });
		expect(resting(t.state)).toBe(true);
		expect([t.state.seats.a.low, t.state.seats.scccc.low]).toEqual([0, 1]);
		roll(t);
		expect(t.state.seats.scccc.power).toBe(5);
		expect(t.state.year).toBe(500);
	});
	test('records an action with its price, place and story', () => {
		const t = paper();
		roll(t);
		deed(t, 'createRace', { name: 'Karun', kind: 'dwarf', where: 'under the mountain', story: 'They dig.' });
		expect(t.state.seats.a.power).toBe(10 - 22);
		expect(t.state.seats.a.spent.createRace).toBe(22);
		expect(race(t, 'Karun')).toMatchObject({ kind: 'dwarf', where: 'under the mountain', creators: ['a'], home: -1 });
		expect(Object.values(t.state.orders)).toHaveLength(1);
		expect(lines(t).at(-1)).toBe('A creates a people: Karun (Dwarves). Where: under the mountain.');
	});
	test('knows every power, and every one has a sentence', () => {
		const t = paper();
		roll(t);
		const at = (x: string, table: string) => ({
			t: { races: 'race', cities: 'city', orders: 'order', avatars: 'avatar', armies: 'army' }[table],
			id: (Object.values((t.state as any)[table]) as any[]).find((y) => y.name === x).id
		});
		deed(t, 'shapeLand', { kind: 'mountains', name: 'Old Teeth' });
		deed(t, 'shapeLand');
		deed(t, 'shapeClimate', { kind: 'rain' });
		deed(t, 'shapeClimate');
		deed(t, 'purifyLand', { where: 'the west' });
		deed(t, 'corruptLand');
		deed(t, 'createRace', { name: 'Karun', kind: 'Stone singers' });
		deed(t, 'createRace', { name: 'Ilen' });
		const [karun, ilen] = [at('Karun', 'races'), at('Ilen', 'races')];
		deed(t, 'createSubrace', { name: 'Deepkarun', target: karun });
		for (const task of ['war', 'alliance', 'peace']) deed(t, 'commandRace', { task, target: karun, other: ilen });
		deed(t, 'commandRace', { task: 'city', target: karun, name: 'Karhold' });
		deed(t, 'commandRace', { task: 'settle', target: karun });
		deed(t, 'commandRace', { task: 'march', target: karun });
		deed(t, 'commandRace', { task: 'other', target: karun });
		const city = at('Karhold', 'cities');
		deed(t, 'commandCity', { task: 'build', target: city, kind: 'wall' });
		deed(t, 'commandCity', { task: 'army', target: city, name: 'Hammers' });
		deed(t, 'commandCity', { task: 'artifact', target: city, name: 'The Bell' });
		deed(t, 'commandCity', { task: 'other', target: city });
		deed(t, 'advanceRace', { target: karun, name: 'Bronze' });
		deed(t, 'advanceCity', { target: city, name: 'Sewers' });
		for (const key of ['purifyRace', 'corruptRace']) deed(t, key, { target: karun });
		for (const key of ['purifyCity', 'corruptCity']) deed(t, key, { target: city });
		deed(t, 'event', { target: karun });
		deed(t, 'event', { name: 'The long rain' });
		deed(t, 'event');
		deed(t, 'createOrder', { target: karun, name: 'Bellringers', kind: 'guild' });
		deed(t, 'commandOrder', { task: 'other', target: at('Bellringers', 'orders') });
		deed(t, 'createAvatar', { name: 'Orm', target: karun });
		const orm = at('Orm', 'avatars');
		deed(t, 'commandAvatar', { task: 'other', target: orm });
		t.must('a', { do: 'happen', what: 'end', target: orm, how: 'dead' });
		deed(t, 'resurrect', { target: orm });
		deed(t, 'catastrophe', { name: 'The great flood', target: city });
		deed(t, 'catastrophe');
		t.must('a', { do: 'happen', what: 'battle', a: at('Hammers', 'armies'), d: ilen, won: 'a' });
		t.must('a', { do: 'happen', what: 'battle', a: orm, d: at('Hammers', 'armies') });
		const bell = { t: 'artifact', id: Object.keys(t.state.artifacts)[0] };
		t.must('a', { do: 'happen', what: 'hand', target: bell, other: orm });
		t.must('a', { do: 'happen', what: 'end', target: city, how: 'taken', other: ilen });
		t.must('a', { do: 'happen', what: 'end', target: city, how: 'ruin' });
		t.must('a', { do: 'happen', what: 'end', target: at('Hammers', 'armies'), how: 'gone' });
		t.must('a', { do: 'happen', what: 'note', name: 'The candle went out.' });
		t.must('a', { do: 'happen', what: 'chance', key: 'winter' });
		t.must('a', { do: 'happen', what: 'chance', key: 'plague', by: 'sbbbb' });
		expect(new Set(Object.keys(t.state.seats.a.spent)).size).toBe(21);
		expect(t.state.artifacts[bell.id].place).toEqual(orm);
		for (const lang of ['en', 'de'] as const) {
			const all = log(t).map((e) => sentence(e, t.state, lang));
			// No gaps, no keys instead of texts, and nothing that was never filled in.
			expect(all.filter((x) => /ev_|_|undefined|\{|\(\)|: \.| {2}/.test(x))).toEqual([]);
		}
		expect(lines(t)).toMatchSnapshot();
	});
	test('refuses what cannot be written down', () => {
		const t = paper();
		roll(t);
		expect(t.send('a', { do: 'deed', key: 'createRace' })).toMatchObject({ code: 'name' });
		expect(t.send('a', { do: 'deed', key: 'commandRace', task: 'city', name: 'X' })).toMatchObject({ code: 'missing' });
		expect(t.send('a', { do: 'deed', key: 'nothing' })).toMatchObject({ code: 'bad' });
		expect(t.send('a', { do: 'act', action: { do: 'shapeLand' } })).toMatchObject({ code: 'notNow' });
		expect(t.send('a', { do: 'propose', subject: { k: 'reopen' } })).toMatchObject({ code: 'notNow' });
	});
	test('takes back one step after the other, dice too', () => {
		const t = paper();
		roll(t);
		deed(t, 'createRace', { name: 'Karun' });
		t.must('a', { do: 'story', seq: t.events.length, text: 'Told on a phone.' });
		t.must('a', { do: 'undo' });
		expect(Object.keys(t.state.races)).toEqual([]);
		expect(t.state.seats.a.power).toBe(10);
		t.must('a', { do: 'undo' });
		expect(resting(t.state)).toBe(true);
		expect(t.state.round).toBe(0);
	});
	test('takes nothing back that would give the turn to somebody who is gone', () => {
		const t = paper();
		expect(t.send('a', { do: 'undo' })).toMatchObject({ ok: false });
		roll(t);
		t.must('a', { do: 'endTurn' });
		t.must('a', { do: 'endTurn' });
		t.must('a', { do: 'kick', seat: 'sbbbb' });
		expect(t.send('a', { do: 'undo' })).toMatchObject({ ok: false });
		expect(t.turn).toBe('scccc');
	});
	test('keeps only the last fifty steps', () => {
		const t = paper();
		roll(t);
		for (let i = 0; i < 60; i++) deed(t, 'shapeLand');
		expect(t.state.undo).toHaveLength(50);
	});
	test('is only recorded by whoever leads it, but everyone can tell stories', () => {
		const t = paper();
		roll(t);
		const seq = deed(t, 'shapeLand', { seat: 'sbbbb' });
		t.must(null, { do: 'takeOver', seat: 'sbbbb', name: 'Ben' });
		expect(t.state.seats.sbbbb.table).toBeUndefined();
		expect(t.send('sbbbb', { do: 'deed', key: 'shapeLand' })).toMatchObject({ code: 'hostOnly' });
		expect(t.send('sbbbb', { do: 'undo' })).toMatchObject({ code: 'hostOnly' });
		t.must('sbbbb', { do: 'story', seq, text: 'It was a long night.' });
		expect(log(t).at(-1)!.data.text).toBe('It was a long night.');
	});
	test('never gives the lead to somebody without a device', () => {
		const t = paper();
		expect(t.send('a', { do: 'host', seat: 'sbbbb' })).toMatchObject({ code: 'missing' });
		t.must('a', { do: 'leave' });
		t.must(null, { do: 'takeOver', seat: 'scccc', name: 'Cleo' });
		expect(t.state.host).toBe('scccc');
	});
	test('goes on when somebody leaves in the middle of a turn', () => {
		const t = paper();
		roll(t);
		t.must('a', { do: 'endTurn' });
		t.must('a', { do: 'kick', seat: 'sbbbb' });
		expect(t.turn).toBe('scccc');
		t.must('a', { do: 'endTurn' });
		expect(resting(t.state)).toBe(true);
	});
});

describe('corrections', () => {
	test('change who did it, the price, the name and the place', () => {
		const t = paper();
		roll(t);
		const seq = deed(t, 'createRace', { name: 'Karum', where: 'north' });
		deed(t, 'purifyRace', { target: { t: 'race', id: race(t, 'Karum').id } });
		t.must('a', { do: 'fix', seq, who: 'sbbbb', paid: 5, name: 'Karun', where: 'south' });
		expect(race(t, 'Karun')).toMatchObject({ creators: ['sbbbb'], where: 'south' });
		expect(t.state.seats.a.power).toBe(10 - 5);
		expect(t.state.seats.sbbbb.power).toBe(6 - 5);
		expect(t.state.seats.a.spent.createRace).toBe(0);
		expect(lines(t).slice(-2)).toEqual([
			'Ben creates a people: Karun. Where: south.',
			'A purifies Karun. Alignment: +1.'
		]);
		// A second correction starts from the first one.
		t.must('a', { do: 'fix', seq, paid: 0 });
		expect(t.state.seats.sbbbb.power).toBe(6);
		t.must('a', { do: 'undo' });
		expect(t.state.seats.sbbbb.power).toBe(1);
	});
	test('take an entry out again, with everything it has changed', () => {
		const t = paper();
		roll(t);
		const made = deed(t, 'createRace', { name: 'Karun' });
		const target = { t: 'race', id: race(t, 'Karun').id };
		const city = deed(t, 'commandRace', { task: 'city', target, name: 'Karhold' });
		const art = deed(t, 'advanceRace', { target, name: 'Bronze' });
		expect(t.send('a', { do: 'fix', seq: made, remove: true })).toMatchObject({ code: 'paperUsed' });
		t.must('a', { do: 'fix', seq: art, remove: true });
		expect(race(t, 'Karun').advances).toEqual([]);
		t.must('a', { do: 'fix', seq: city, remove: true });
		t.must('a', { do: 'fix', seq: made, remove: true });
		expect([t.state.races, t.state.cities, t.state.orders]).toEqual([{}, {}, {}]);
		expect(t.state.seats.a.power).toBe(10);
		expect(log(t).some((e) => e.type === 'race')).toBe(false);
		expect(t.send('a', { do: 'fix', seq: made, remove: true })).toMatchObject({ code: 'missing' });
	});
	test('bring back what was lost', () => {
		const t = paper();
		roll(t);
		deed(t, 'createAvatar', { name: 'Orm' });
		deed(t, 'createAvatar', { name: 'Ulf' });
		const [orm, ulf] = Object.keys(t.state.avatars).map((id) => ({ t: 'avatar', id }));
		const seq = t.events.length + 1;
		t.must('a', { do: 'happen', what: 'battle', a: orm, d: ulf, won: 'a', fall: true });
		expect(t.state.avatars[ulf.id].alive).toBe(false);
		expect(lines(t).at(-1)).toBe('Battle: Orm against Ulf. Orm wins. Ulf dies.');
		t.must('a', { do: 'fix', seq, remove: true });
		expect(t.state.avatars[ulf.id].alive).toBe(true);
	});
	test('leave the entries in their place for the server', () => {
		const t = paper();
		roll(t);
		const seq = deed(t, 'shapeLand', { name: 'Hill' });
		t.must('a', { do: 'fix', seq, remove: true });
		const all = mend(t.events as LogEntry[]);
		expect(all).toHaveLength(t.events.length);
		expect(all[seq - 1].data.removed).toBe(true);
	});
});

describe('gods, objectives and ages on paper', () => {
	test('strokes turn into power at the end of an age', () => {
		const t = paper(['rules.gods', true]);
		roll(t);
		for (let i = 0; i < 6; i++) t.must('a', { do: 'mark', god: 4, by: 1 });
		t.must('a', { do: 'mark', god: 2, by: -1 });
		expect(t.state.paper!.marks[4]).toBe(6);
		expect(t.state.paper!.marks[2]).toBe(0);
		expect(t.send('a', { do: 'age' })).toMatchObject({ code: 'notNow' });
		for (let i = 0; i < 3; i++) t.must('a', { do: 'endTurn' });
		expect(t.send('a', { do: 'age', gods: { a: 4, sbbbb: 4 } })).toMatchObject({ code: 'paperGods' });
		t.must('a', { do: 'age', gods: { a: 4, sbbbb: 2 } });
		expect(t.state.age).toBe(1);
		expect(t.state.seats.a.power).toBe(16);
		expect(t.state.paper!.marks[4]).toBe(0);
	});
	test('objectives pay with the next dice, also over the end of an age', () => {
		const t = paper(['rules.goals', true]);
		roll(t);
		const { row } = t.state.goals!;
		expect(row).toHaveLength(3);
		t.must('a', { do: 'objective', card: row[0], seat: 'scccc' });
		const { scccc: due } = t.state.goals!.due;
		expect(due).toBeGreaterThan(0);
		expect(t.state.goals!.row).not.toContain(row[0]);
		const to = ['hA', 'h2', 'h3', 'h4', 'h5'].find((c) => !t.state.goals!.row.includes(c))!;
		t.must('a', { do: 'swap', card: row[1], to });
		expect(t.state.goals!.row[1]).toBe(to);
		for (let i = 0; i < 3; i++) t.must('a', { do: 'endTurn' });
		t.must('a', { do: 'age' });
		expect(t.state.goals!.age).toBe(1);
		const before = t.state.seats.scccc.power;
		roll(t);
		expect(t.state.seats.scccc.power).toBe(before + 2 + 1 + due);
		expect(t.state.goals!.due).toEqual({});
	});
	test('ends after the third age, and the lead writes down the epilogue', () => {
		const t = paper(['rules.gods', true]);
		for (let age = 0; age < 3; age++) {
			roll(t);
			for (let i = 0; i < 3; i++) t.must('a', { do: 'endTurn' });
			t.must('a', { do: 'age', gods: { sbbbb: 1 } });
		}
		expect(t.state.phase).toBe('finished');
		t.must('a', { do: 'epilogue', lines: ['And the sea came back.'] });
		expect(log(t).at(-1)).toMatchObject({ type: 'epilogue', seat: 'sbbbb' });
		expect(tally(t.state, t.events)).toMatchObject({ players: 3, reach: 4 });
		t.must('a', { do: 'reopen' });
		expect(resting(t.state)).toBe(true);
	});
	test('the numbers can be set right by hand', () => {
		const t = paper();
		roll(t);
		t.must('a', { do: 'power', seat: 'sbbbb', to: 17, low: 2 });
		expect(t.state.seats.sbbbb).toMatchObject({ power: 17, low: 2 });
	});
});

test('worlds with a map know nothing of all this', () => {
	const t = new Table().begin();
	expect(t.send('a', { do: 'dice' })).toMatchObject({ code: 'notNow' });
	expect(t.send('a', { do: 'player', id: 'sxxxx', name: 'X' })).toMatchObject({ code: 'notNow' });
	expect(t.send('a', { do: 'paper', on: true })).toMatchObject({ code: 'started' });
});
