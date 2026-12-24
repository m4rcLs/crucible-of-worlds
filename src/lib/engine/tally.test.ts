import { describe, expect, test } from 'vitest';
import { combine, groupKeys, noSums, steps, sums, tally, type Tally } from './tally.ts';
import { voided } from './index.ts';
import { Table } from './testing/table.ts';

const count = (x: Table) => {
	const gone = voided(x.events);
	return tally(
		x.state,
		x.events.filter((e) => !gone.has(e.seq))
	);
};
const active = (x: Table) => x.state.order[x.state.active];
const land = (x: Table) => x.state.map!.terrain.findIndex((y) => y === 'grass');
function round(x: Table) {
	const n = x.state.round;
	while (x.state.round === n) x.must(active(x), { do: 'endTurn' });
}
const start = () => {
	const x = new Table(3);
	x.begin([
		['power.start', 300],
		['rules.avatars', true],
		['costs.event.0', 9],
		['costs.event.1', 9]
	]);
	return x;
};

describe('the numbers of a world', () => {
	test('do not exist before its first age', () => {
		expect(tally(new Table().state, [])).toBeNull();
	});
	test('count land, peoples, lives and power', () => {
		const x = start();
		const me = active(x);
		const act = (action: object) => x.must(me, { do: 'act', action });
		act({ do: 'createRace', kind: 'elf', name: 'Secretfolk', hex: land(x), story: 'They woke by the river.' });
		const race = Object.keys(x.state.races)[0];
		act({
			do: 'createAvatar',
			name: 'Hiddenname',
			weaknesses: [{ name: 'Pride', when: { on: 'always' } }],
			form: 'dragon',
			calling: 'wizard',
			tier: 'heroic',
			hex: land(x)
		});
		const [avatar] = Object.keys(x.state.avatars);
		act({ do: 'catastrophe', name: 'Flood', climate: 'storm', hexes: [land(x)], hits: [{ t: 'avatar', id: avatar }] });
		const fallen = count(x)!;
		expect(fallen.groups.avatar).toEqual({ fallen: 1 });
		act({ do: 'resurrect', avatar });
		const n = count(x)!;
		expect(n.groups.avatar).toEqual({ returned: 1 });
		expect(n.groups.kind).toEqual({ elf: 1 });
		expect(n.groups.race).toEqual({ first: 1 });
		expect(n.groups.form).toEqual({ dragon: 1 });
		expect(n.sums).toMatchObject({ worlds: 1, rounds: 1, races: 1, avatars: 1, falls: 1, returns: 1, catastrophes: 1 });
		expect(n.sums.words).toBeGreaterThanOrEqual(5);
		expect(Object.values(n.groups.terrain).reduce((a, b) => a + b, 0)).toBe(120);
		expect(Object.values(n.groups.alignLand).reduce((a, b) => a! + b!, 0)).toBe(120);
		// The power of all players together is what has been counted event by event.
		const spent = Object.values(x.state.seats).flatMap((s) => Object.values(s.spent));
		expect(n.sums.power).toBe(spent.reduce((a, b) => a + b, 0));
		expect(Object.values(n.groups.power0).reduce((a, b) => a + b, 0)).toBe(n.sums.power);
		expect(n.groups.rule).toEqual({ avatars: 1 });
		expect(n.groups.setting).toEqual({ 'power.start': 1, 'costs.event': 1 });
		expect(race).toBeTruthy();
		// Nothing anyone typed is part of it.
		expect(JSON.stringify(n)).not.toMatch(/Secretfolk|Hiddenname|river|Flood/);
	});
	test('forget what has been taken back', () => {
		const x = start();
		const before = count(x)!;
		x.must(active(x), { do: 'act', action: { do: 'createRace', kind: 'orc', name: 'Gone', hex: land(x) } });
		expect(count(x)!.sums.power).toBeGreaterThan(before.sums.power);
		x.must(active(x), { do: 'undo' });
		expect(count(x)).toEqual(before);
	});
	test('years follow the rounds, and every round brings dice', () => {
		const x = start();
		round(x);
		round(x);
		const n = count(x)!;
		expect(n.sums).toMatchObject({ rounds: 3, years: 1000 });
		expect(Object.values(n.groups.dice).reduce((a, b) => a! + b!, 0)).toBe(9);
		expect(n.reach).toBe(1);
		expect(n.hours).toBeNull();
	});
});

describe('all worlds together', () => {
	const world = (over: Partial<Tally>, years = 0, rounds = 1): Tally => ({
		sums: { ...noSums(), worlds: 1, years, rounds },
		groups: Object.fromEntries(
			groupKeys.map((k) => [k, k === 'terrain' ? { sea: 3 } : {}])
		) as unknown as Tally['groups'],
		records: { years, rounds, races: 1, level: 0, fights: 0, blast: 0 },
		players: 3,
		reach: 1,
		hours: null,
		...over
	});
	test('are grouped in steps without gaps', () => {
		const day = 86_400_000;
		const n = combine(
			[
				{ tally: world({}, 999, 5), active: 100 * day },
				{ tally: world({ players: 9, reach: 3 }, 1000, 6), active: 90 * day },
				{ tally: world({ reach: 4, hours: 12 }, 25_000, 40), active: 10 * day }
			],
			noSums(),
			100 * day
		);
		expect(n.spread.years).toEqual([1, 1, 0, 0, 1]);
		expect(n.spread.rounds).toEqual([1, 1, 0, 0, 0, 1]);
		expect(n.spread.players).toEqual([0, 0, 2, 0, 0, 1]);
		expect(n.spread.pace).toEqual([0, 1, 0, 0]);
		expect(n.reach).toEqual([3, 2, 2, 1]);
		expect([n.worlds, n.week, n.month]).toEqual([3, 1, 2]);
		expect(n.groups.terrain).toEqual({ sea: 9 });
		expect(n.records.years).toBe(25_000);
		for (const [k, x] of Object.entries(n.spread)) expect(x).toHaveLength(steps[k as 'rounds'].length);
	});
	test('without any world everything is zero', () => {
		const n = combine([], noSums(), 1);
		expect(sums.every((k) => n.sums[k] === 0)).toBe(true);
		expect(n.reach).toEqual([0, 0, 0, 0]);
	});
});
