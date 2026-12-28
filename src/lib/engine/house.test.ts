import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { distance, neighbours } from './hex.ts';
import { drawn, godOf, goalCards, GODS, matches, needsWord, reward, share, VALUE } from './index.ts';
import { sentences } from './gods.ts';
import { Table } from './testing/table.ts';

const GODS_ON: [string, unknown][] = [['rules.gods', true]];
const GOALS_ON: [string, unknown][] = [['rules.goals', true]];
const act = (action: object) => ({ do: 'act', action });
const doc = readFileSync('docs/table-rules.md', 'utf8');
const ages = ['First', 'Second', 'Third'];

/** Marks each god got through the last command, as [god, …]. */
const fed = (t: Table, from: number) =>
	t.events.filter((e) => e.seq > from).flatMap((e) => (e.data.fed ?? []) as number[]);
function does(t: Table, action: object) {
	const n = t.events.length;
	t.give(t.turn, 500);
	t.must(t.turn, act(action));
	return fed(t, n).sort();
}
/** A row of cards of our choice, for tests of a single objective. */
function lay(t: Table, row: string[]) {
	t.state = { ...t.state, goals: { ...t.state.goals!, row } };
}
const rich = (t: Table) => t.give(t.turn, 500);
/** Grass whose surroundings are grass up to this distance. */
const meadow = (t: Table, far = 1, not: number[] = []) => {
	const m = t.state.map!;
	const hex = t
		.landHexes()
		.find(
			(h) =>
				m.terrain.every((x, i) => distance(m, h, i) > far || x === 'grass') &&
				not.every((x) => distance(m, x, h) > 2 * far)
		);
	if (hex === undefined) throw new Error('no meadow');
	return hex;
};
const upTo = (t: Table, age: number) => {
	for (const p of ['a', 'b', 'c']) t.must(p, { do: 'ageWish', on: true });
	while (t.state.age < age) {
		if (!t.state.ageWish.length) for (const p of ['a', 'b', 'c']) t.must(p, { do: 'ageWish', on: true });
		t.nextRound();
	}
};
const SHORT: [string, unknown][] = [0, 1, 2].flatMap((a) => [
	[`ages.min.${a}`, 1],
	[`ages.free.${a}`, 1]
]);

describe('table rules and app agree', () => {
	it('on the marks of every god', () => {
		const marks = ages.map((age) =>
			doc
				.split(`### The gods of the ${age} Age`)[1]
				.split('###')[0]
				.split('\n')
				.filter((l) => l.startsWith('| ♦'))
				.map((l) => Number(l.split('|')[4]))
		);
		expect(GODS.map((x) => x.map((g) => g.marks))).toEqual(marks);
	});
	it('on the power of every objective', () => {
		ages.forEach((age, i) => {
			const parts = [...doc.matchAll(new RegExp(`### ${age} Age: [^\\n]+\\n([^#]+)`, 'g'))].map((m) => m[1]).join('');
			const rows = [...parts.matchAll(/^\| ([♥♠])(\w+) \|.*\| (\d) \|$/gm)].map((m) => [
				(m[1] === '♥' ? 'h' : 's') + m[2],
				Number(m[3])
			]);
			expect(rows).toHaveLength(26);
			expect(VALUE[i]).toEqual(Object.fromEntries(rows));
		});
	});
	it('on every name, so that the printed page fits this document', () => {
		const text = JSON.parse(readFileSync('messages/en.json', 'utf8')) as Record<string, string>;
		ages.forEach((_, age) => {
			for (const god of GODS[age].keys()) expect(doc).toContain(`| **${text[`god_${age}_${god}_t`]}** ·`);
			for (const c of goalCards[age])
				expect(doc).toContain(`| ${c.replace('h', '♥').replace('s', '♠')} | **${text[`goal_${age}_${c}`]}.**`);
		});
	});
	it('on which objectives need an explanation', () => {
		const plan = readFileSync('docs/planning/11-personas-objectives.md', 'utf8');
		ages.forEach((age, i) => {
			const row = plan.match(new RegExp(`^\\| ${age} \\| (♥[^|]+)\\| ([^|]+)\\|$`, 'm'))!;
			const list = (x: string) =>
				x
					.trim()
					.split(' ')
					.map((c) => c.replace('♥', 'h').replace('♠', 's'));
			for (const c of goalCards[i]) expect([c, needsWord(i, c)]).toEqual([c, list(row[2]).includes(c)]);
			expect([...list(row[1]), ...list(row[2])].sort()).toEqual([...goalCards[i]].sort());
		});
	});
	it('on the scale', () => {
		expect([0, 1, 2, 3, 5, 6, 8, 9, 12, 13, 17, 18, 23, 40].map((m) => reward(m, 4))).toEqual([
			0, 2, 2, 4, 4, 6, 6, 8, 8, 10, 10, 11, 12, 15
		]);
		expect([1, 5, 6, 25].map((m) => reward(m, 6))).toEqual([2, 4, 4, 10]);
		expect([0, 5, 6, 12, 13].map((m) => share(m, 4))).toEqual([1, 1, 2, 2, 3]);
	});
});

describe('gods', () => {
	it('change nothing while switched off', () => {
		const t = new Table().begin();
		expect(t.state.gods).toBeNull();
		expect(t.state.goals).toBeNull();
		expect(does(t, { do: 'shapeLand', terrain: 'forest', hexes: [meadow(t)] })).toEqual([]);
		expect(t.state.acts).toEqual([]);
	});
	it('everyone draws two and keeps one, nobody the same', () => {
		const t = new Table(3, ['a', 'b', 'c', 'd', 'e']).begin(GODS_ON);
		const all = ['a', 'b', 'c', 'd', 'e'].flatMap((p) => drawn(t.state, p, t.hidden));
		expect([...all].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
		t.must('b', { do: 'keepGod', n: 1 });
		expect(godOf(t.state, 'b', t.hidden)).toBe(drawn(t.state, 'b', t.hidden)[1]);
		expect(t.send('b', { do: 'keepGod', n: 0 }).ok).toBe(false);
		t.nextRound();
		expect(t.send('a', { do: 'keepGod', n: 1 })).toMatchObject({ code: 'godKept' });
		expect(godOf(t.state, 'a', t.hidden)).toBe(drawn(t.state, 'a', t.hidden)[0]);
	});
	it('six or more draw one each, and late joiners get one nobody plays', () => {
		const six = new Table(4, ['a', 'b', 'c', 'd', 'e', 'f']).begin(GODS_ON);
		expect(drawn(six.state, 'c', six.hidden)).toHaveLength(1);
		expect(six.send('c', { do: 'keepGod', n: 0 }).ok).toBe(false);
		const t = new Table(5, ['a', 'b', 'c', 'd', 'e']).begin(GODS_ON);
		t.must('a', { do: 'keepGod', n: 1 });
		for (const p of ['f', 'g', 'h']) t.must(p, { do: 'join', name: p });
		t.nextRound();
		const all = Object.keys(t.state.seats).map((p) => godOf(t.state, p, t.hidden));
		expect(new Set(all).size).toBe(8);
		expect(all).not.toContain(null);
	});
	it('never show in the state or the events who plays whom before the age ends', () => {
		const play = (kept: number, turned: boolean) => {
			const t = new Table(6).begin([...GODS_ON, ...SHORT]);
			if (turned) {
				const old = t.hidden.order;
				t.hidden.order = (p, n) => [...old(p, n)].reverse();
			}
			for (const p of ['a', 'b', 'c']) t.must(p, { do: 'keepGod', n: kept });
			does(t, { do: 'shapeLand', terrain: 'forest', hexes: [meadow(t)] });
			t.must('a', { do: 'ageWish', on: true });
			const before = JSON.stringify([t.events, t.state]);
			t.nextRound();
			return { before, after: JSON.stringify(t.events) };
		};
		const [x, y] = [play(0, false), play(1, true)];
		expect(x.before).toBe(y.before);
		expect(x.after).not.toBe(y.after);
	});
	it('are fed by what happens in the First Age', () => {
		const t = new Table(1, ['a', 'b', 'c', 'd']).begin(GODS_ON);
		const next = () => t.must(t.turn, { do: 'endTurn' });
		const hex = meadow(t, 2);
		const near = neighbours(t.state.map!, hex);
		expect(does(t, { do: 'shapeLand', terrain: 'mountains', hexes: [hex] })).toEqual([0]);
		// Only once per turn, however often it fits.
		expect(does(t, { do: 'shapeLand', terrain: 'hills', hexes: [near[0]] })).toEqual([]);
		next();
		expect(does(t, { do: 'shapeLand', terrain: 'forest', hexes: [near[1]] })).toEqual([4]);
		expect(does(t, { do: 'shapeClimate', climate: 'fog', hexes: [near[2]] })).toEqual([2]);
		next();
		// Barren land next to the green, on ground somebody had shaped before.
		expect(does(t, { do: 'shapeLand', terrain: 'desert', hexes: [near[1]] })).toEqual([5, 6, 8]);
		expect(does(t, { do: 'shapeLand', landmark: 'cave', name: 'Umbral Maw', hexes: [near[3]] })).toEqual([0, 7, 9]);
		next();
		expect(does(t, { do: 'shapeLand', river: true, hexes: [near[4], near[3]] })).toEqual([1]);
		const n = t.events.length;
		t.must('d', { do: 'place', river: Object.keys(t.state.map!.rivers).at(-1), name: 'Silverrun' });
		expect(fed(t, n)).toEqual([9]);
		expect(does(t, { do: 'catastrophe', name: 'Fall', terrain: 'ash', hexes: [near[5]] })).toEqual([3, 5, 6]);
		expect(t.state.gods!.marks[0]).toBe(2);
		expect(t.state.gods!.marks[3]).toBe(3);
	});
	it('count twice a turn with three players', () => {
		const t = new Table().begin(GODS_ON);
		const hex = meadow(t);
		const near = neighbours(t.state.map!, hex);
		for (const h of near.slice(0, 3)) does(t, { do: 'shapeLand', terrain: 'forest', hexes: [h] });
		expect(t.state.gods!.marks[4]).toBe(2);
	});
	it('lose their marks when something is taken back', () => {
		const t = new Table().begin(GODS_ON);
		const id = t.turn;
		does(t, { do: 'shapeLand', terrain: 'forest', hexes: [meadow(t)] });
		expect(t.state.gods!.marks[4]).toBe(1);
		t.must('c', { do: 'keepGod', n: 1 });
		t.must(id, { do: 'undo' });
		expect(t.state.gods!.marks[4]).toBe(0);
		// What another player chose meanwhile stays.
		expect(t.send('c', { do: 'keepGod', n: 0 })).toMatchObject({ code: 'godKept' });
	});
	it('are fed by what happens in the Second and Third Age', () => {
		const t = new Table(2, ['a', 'b', 'c', 'd']).begin([...GODS_ON, ...SHORT, ['rules.avatars', true]]);
		t.must('a', { do: 'ageWish', on: true });
		t.nextRound();
		expect(t.state.age).toBe(1);
		const x = meadow(t, 1);
		const y = meadow(t, 1, [x]);
		const next = () => t.must(t.turn, { do: 'endTurn' });
		expect(does(t, { do: 'createRace', kind: 'elf', name: 'Aerin', hex: x })).toEqual([0]);
		const first = t.turn;
		const race = Object.keys(t.state.races)[0];
		expect(does(t, { do: 'commandRace', race, task: 'city', hex: x, name: 'Ilva' })).toEqual([5]);
		const city = Object.keys(t.state.cities)[0];
		expect(does(t, { do: 'commandCity', city, task: 'build', building: 'forge' })).toEqual([1]);
		expect(does(t, { do: 'commandCity', city, task: 'build', building: 'tower' })).toEqual([7]);
		expect(does(t, { do: 'commandCity', city, task: 'build', building: 'temple' })).toEqual([6]);
		expect(does(t, { do: 'commandRace', race, task: 'other', story: 'They dance.', subject: 'festival' })).toEqual([2]);
		expect(does(t, { do: 'align', target: { t: 'race', id: race }, dir: 1 })).toEqual([4]);
		expect(does(t, { do: 'align', target: { t: 'city', id: city }, dir: -1 })).toEqual([3]);
		// A story needs somebody else's creation.
		expect(
			t.send(
				first,
				act({ do: 'advance', target: { t: 'race', id: race }, name: 'Runes', refers: { t: 'race', id: race } })
			)
		).toMatchObject({ code: 'refers' });
		next();
		expect(
			does(t, {
				do: 'advance',
				target: { t: 'race', id: race },
				name: 'Steel',
				field: 'craft',
				story: 'It is said that Aerin found it. Nobody asked where.',
				refers: { t: 'race', id: race }
			})
		).toEqual([1, 9]);
		expect(does(t, { do: 'event', target: { t: 'race', id: race }, task: 'other', story: 's' })).toEqual([8]);
		expect(does(t, { do: 'createRace', kind: 'orc', name: 'Morg', hex: y })).toEqual([0]);
		const other = Object.keys(t.state.races)[1];
		t.must('a', { do: 'ageWish', on: true });
		t.nextRound();
		expect(t.state.age).toBe(2);
		t.until(first);
		expect(does(t, { do: 'commandRace', race, task: 'alliance', other })).toEqual([4]);
		expect(does(t, { do: 'commandRace', race, task: 'war', other })).toEqual([0, 5]);
		expect(does(t, { do: 'commandCity', city, task: 'build', building: 'wonder' })).toEqual([8]);
		expect(does(t, { do: 'commandCity', city, task: 'build', building: 'wall' })).toEqual([1]);
		expect(does(t, { do: 'align', target: { t: 'race', id: race }, dir: 1 })).toEqual([9]);
		const weak = [{ name: 'x', when: { on: 'attack' } }];
		expect(does(t, { do: 'createAvatar', name: 'Hero', hex: x, tier: 'heroic', weaknesses: weak })).toEqual([6]);
		const n = t.events.length;
		t.must(first, { do: 'prophecy', text: 'The tower will fall.' });
		expect(fed(t, n)).toEqual([7]);
		expect(t.send(first, { do: 'prophecy', text: 'Again.' })).toMatchObject({ code: 'prophecyOpen' });
		const id = Object.keys(t.state.prophecies)[0];
		expect(t.send('b', { do: 'prophecyTrue', id })).toMatchObject({ code: 'prophecySoon' });
		next();
		t.must('b', { do: 'prophecyTrue', id });
		expect(t.send('b', { do: 'prophecyTrue', id })).toMatchObject({ code: 'missing' });
		expect(
			does(t, {
				do: 'catastrophe',
				name: 'Fire',
				hexes: [x],
				hits: [{ t: 'avatar', id: Object.keys(t.state.avatars)[0] }]
			})
		).toEqual([2, 3]);
		const avatar = does(t, { do: 'createAvatar', name: 'Foe', hex: y, tier: 'heroic', weaknesses: weak });
		expect(avatar).toEqual([6]);
		next();
		expect(does(t, { do: 'commandAvatar', avatar: Object.keys(t.state.avatars)[1], task: 'move', to: y + 1 })).toEqual([
			5
		]);
	});
	it('are shown at the end of an age and pay at once', () => {
		const t = new Table(8).begin([...GODS_ON, ...SHORT]);
		const god = Object.fromEntries(['a', 'b', 'c'].map((p) => [p, godOf(t.state, p, t.hidden)!]));
		for (let i = 0; i < 2; i++) {
			does(t, { do: 'shapeLand', terrain: 'forest', hexes: [t.landHexes()[0]] });
			does(t, { do: 'shapeLand', terrain: 'swamp', hexes: [t.landHexes()[0]] });
		}
		t.must('a', { do: 'ageWish', on: true });
		const marks = t.state.gods!.marks;
		const had = Object.fromEntries(Object.values(t.state.seats).map((p) => [p.id, p.power]));
		t.nextRound();
		const e = t.events.find((x) => x.type === 'gods')!;
		const rolls = t.state.rolls;
		for (const p of ['a', 'b', 'c']) {
			expect(e.data.list.find((x: any) => x.seat === p)).toMatchObject({ god: god[p], marks: marks[god[p]] });
			const roll = rolls[p].dice[0] + rolls[p].dice[1] + rolls[p].bonus;
			expect(t.state.seats[p].power).toBe(had[p] + reward(marks[god[p]], 3) + roll);
		}
		expect(t.state.gods).toMatchObject({ age: 1, deal: 2, marks: Array(10).fill(0) });
	});
	it('tell the epilogue after the last age, fewest marks first', () => {
		const t = new Table(9).begin([...GODS_ON, ...SHORT]);
		upTo(t, 2);
		t.must('a', { do: 'ageWish', on: true });
		t.nextRound();
		expect(t.state.phase).toBe('finished');
		const e = t.state.epilogue!;
		expect(e.list).toHaveLength(3);
		const marks = t.events.findLast((x) => x.type === 'gods')!.data.list as { seat: string; marks: number }[];
		const by = e.list.map((x) => marks.find((m) => m.seat === x.seat)!.marks);
		expect(by).toEqual([...by].sort((a, b) => a - b));
		const [p, q, r] = e.list.map((x) => x.seat);
		expect(t.send(q, { do: 'epilogue', lines: ['Me!'] })).toMatchObject({ code: 'notYourTurn' });
		expect(t.send(p, { do: 'epilogue', lines: ['One.', 'Two.', 'Three.', 'Four.'] })).toMatchObject({
			code: 'epilogueLong'
		});
		t.must(p, { do: 'epilogue', lines: ['The rivers slept.'] });
		t.must(q, { do: 'leave' });
		t.must(r, { do: 'epilogue', lines: ['Then they woke.'] });
		expect(t.state.epilogue!.at).toBe(3);
		expect(t.send(r, { do: 'epilogue', lines: ['And again.'] })).toMatchObject({ code: 'notNow' });
	});
	it('counts sentences', () => {
		expect(sentences('One. Two!')).toBe(2);
		expect(sentences('Just one …')).toBe(1);
		expect(sentences('No end')).toBe(0);
		expect(sentences('Wirklich?! Ja.')).toBe(2);
	});
});

describe('objectives', () => {
	const start = (more: [string, unknown][] = [], seed = 1) => new Table(seed).begin([...GOALS_ON, ...more]);
	it('lie open: two simple ones and one that builds on others, later the other way round', () => {
		const t = start(SHORT);
		const suits = () => t.state.goals!.row.map((c) => c[0]).join('');
		expect(suits()).toBe('hhs');
		t.must('a', { do: 'ageWish', on: true });
		t.nextRound();
		expect(suits()).toBe('hss');
	});
	it('bring power with the next dice, at most what was spent and at least 2', () => {
		const t = start();
		const id = t.turn;
		lay(t, ['h5', 'h3', 's2']);
		rich(t);
		t.must(id, act({ do: 'shapeLand', landmark: 'tree', name: 'Elder Oak', hexes: [meadow(t)] }));
		expect(t.send(id, { do: 'fulfil', card: 'h3' })).toMatchObject({ code: 'goalNot' });
		t.must(id, { do: 'fulfil', card: 'h5' });
		expect(t.state.goals!.row).toHaveLength(3);
		expect(t.state.goals!.row[2][0]).toBe('h');
		expect(t.state.goals!.due).toEqual({ [id]: 2 });
		// One per turn, and the new card is known, so nothing can be undone freely.
		t.must(id, act({ do: 'shapeLand', terrain: 'swamp', hexes: [meadow(t)] }));
		lay(t, ['h3', 'h5', 's2']);
		expect(t.send(id, { do: 'fulfil', card: 'h3' })).toMatchObject({ code: 'goalOnce' });
		t.must(id, { do: 'undo' });
		expect(t.send(id, { do: 'undo' })).toMatchObject({ code: 'nothingUndo' });
		const had = t.state.seats[id].power;
		t.nextRound();
		const r = t.state.rolls[id];
		expect(r.goal).toBe(2);
		expect(t.state.seats[id].power).toBe(had + 2 + r.bonus + r.dice[0] + r.dice[1]);
		expect(t.state.goals!.due).toEqual({});
	});
	it('need words where the app cannot judge, and count only for the own turn', () => {
		const t = start();
		const id = t.turn;
		rich(t);
		t.must(id, act({ do: 'shapeLand', terrain: 'mountains', hexes: [meadow(t)] }));
		lay(t, ['hJ', 'h5', 's2']);
		expect(t.send(id, { do: 'fulfil', card: 'hJ' })).toMatchObject({ code: 'goalHow' });
		expect(matches(t.state, id).map((m) => m.card)).toEqual(['hJ']);
		t.must(id, { do: 'endTurn' });
		expect(matches(t.state, id)).toEqual([]);
		expect(t.send(t.turn, { do: 'fulfil', card: 'hJ', how: 'x' })).toMatchObject({ code: 'goalNot' });
	});
	it('change if nobody uses them for a whole round', () => {
		const t = start();
		const row = t.state.goals!.row;
		t.nextRound();
		const now = t.state.goals!.row;
		expect(now.slice(0, 2)).toEqual(row.slice(1));
		expect(now[2]).not.toBe(row[0]);
		expect(now[2][0]).toBe(row[0][0]);
	});
	it('the pile runs through all cards, is shuffled again and never shows a card twice at once', () => {
		const t = start([
			['ages.min.0', 90],
			['ages.free.0', 90]
		]);
		const seen = new Set<string>();
		for (let i = 0; i < 60; i++) {
			for (const c of t.state.goals!.row) seen.add(c);
			expect(new Set(t.state.goals!.row).size).toBe(3);
			t.nextRound();
		}
		expect(seen.size).toBe(26);
	});
	it('recognises work on the land', () => {
		const t = new Table(1).begin(GOALS_ON, { mountains: 0, rivers: 0 });
		const dry = t.state.map!.terrain.map((x) => (x === 'lake' ? 'grass' : x));
		t.state = { ...t.state, map: { ...t.state.map!, terrain: dry } };
		const [a, m] = [t.turn, t.state.map!];
		const hex = meadow(t, 2);
		const near = neighbours(m, hex);
		const fits = (card: string, action: object) => {
			const seat = t.turn;
			lay(t, [card]);
			const ok = () => matches(t.state, seat).length > 0;
			rich(t);
			t.must(seat, act(action));
			const result = ok();
			return result;
		};
		expect(fits('h3', { do: 'shapeLand', terrain: 'jungle', hexes: [near[0]] })).toBe(true);
		expect(fits('h7', { do: 'shapeLand', terrain: 'jungle', hexes: [near[1]] })).toBe(true);
		expect(fits('h9', { do: 'shapeLand', terrain: 'peaks', hexes: [near[2], near[3]] })).toBe(true);
		expect(fits('h2', { do: 'shapeLand', terrain: 'lake', hexes: [near[4]] })).toBe(true);
		expect(fits('h10', { do: 'shapeLand', terrain: 'chasm', hexes: [near[5]] })).toBe(true);
		expect(fits('hQ', { do: 'shapeClimate', climate: 'storm', hexes: [near[5]] })).toBe(true);
		expect(fits('s2', { do: 'shapeLand', terrain: 'swamp', hexes: [near[5]] })).toBe(false);
		t.must(a, { do: 'endTurn' });
		expect(fits('h3', { do: 'shapeLand', terrain: 'jungle', hexes: [hex] })).toBe(false);
		expect(fits('s3', { do: 'shapeLand', terrain: 'jungle', hexes: [near[5]] })).toBe(true);
		expect(fits('s2', { do: 'shapeLand', terrain: 'swamp', hexes: [near[0]] })).toBe(true);
		expect(fits('s6', { do: 'shapeClimate', climate: 'rain', hexes: [near[1]] })).toBe(true);
		expect(fits('sJ', { do: 'shapeLand', river: true, hexes: [near[4], hex] })).toBe(true);
		expect(fits('h8', { do: 'shapeLand', river: true, hexes: [near[2], near[1]] })).toBe(false);
		expect(fits('sQ', { do: 'catastrophe', name: 'Flood', terrain: 'sea', hexes: [near[2]] })).toBe(false);
		expect(fits('sQ', { do: 'catastrophe', name: 'Flood', terrain: 'sea', hexes: [near[0]] })).toBe(true);
	});
	it('recognises islands and contrasts made by several actions of one turn', () => {
		const t = new Table(1).begin([...GOALS_ON], { land: 5 });
		const m = t.state.map!;
		const free = m.terrain.flatMap((_, h) =>
			m.terrain.every((x, i) => distance(m, h, i) > 4 || ['sea', 'coast'].includes(x)) ? [h] : []
		);
		const [x, y] = free.flatMap((p) => free.filter((q) => distance(m, p, q) === 2).map((q) => [p, q]))[0];
		const id = t.turn;
		rich(t);
		lay(t, ['hA', 'h6', 'sK']);
		t.must(id, act({ do: 'shapeLand', terrain: 'grass', hexes: [x] }));
		expect(matches(t.state, id)).toEqual([]);
		t.must(id, act({ do: 'shapeLand', terrain: 'desert', hexes: [y] }));
		expect(matches(t.state, id)).toMatchObject([{ card: 'hA', power: 4 }]);
		const between = neighbours(m, x).find((h) => neighbours(m, y).includes(h))!;
		t.must(id, act({ do: 'shapeLand', terrain: 'forest', hexes: [between] }));
		expect(matches(t.state, id).map((c) => c.card)).toEqual(['h6']);
		t.must(id, { do: 'endTurn' });
		rich(t);
		const isle = free.find((h) => distance(m, h, x) === 3 && distance(m, h, y) > 2 && distance(m, h, between) > 1);
		if (isle === undefined) throw new Error('no place');
		t.must(t.turn, act({ do: 'shapeLand', terrain: 'grass', hexes: [isle] }));
		expect(matches(t.state, t.turn).map((c) => c.card)).toEqual(['sK']);
	});
	it('recognises deeds among peoples', () => {
		const t = start([...SHORT, ['rules.citySize', true]]);
		t.must('a', { do: 'ageWish', on: true });
		t.nextRound();
		const x = meadow(t, 1);
		const y = meadow(t, 1, [x]);
		const fits = (card: string, action: object) => {
			lay(t, [card]);
			rich(t);
			t.must(t.turn, act(action));
			return matches(t.state, t.turn).length > 0;
		};
		const first = t.turn;
		expect(fits('hA', { do: 'createRace', kind: 'elf', name: 'Aerin', hex: x })).toBe(true);
		const race = Object.keys(t.state.races)[0];
		const target = { t: 'race', id: race };
		expect(fits('h2', { do: 'commandRace', race, task: 'city', hex: x, name: 'Ilva' })).toBe(true);
		expect(fits('s7', { do: 'advance', target, name: 'Runes' })).toBe(false);
		expect(fits('h7', { do: 'align', target, dir: 1 })).toBe(true);
		expect(fits('s8', { do: 'commandRace', race, task: 'settle', hexes: [x, x + 1] })).toBe(false);
		t.must(first, { do: 'endTurn' });
		const second = t.turn;
		expect(fits('s7', { do: 'advance', target, name: 'Steel' })).toBe(true);
		expect(fits('s6', { do: 'event', target, task: 'other', story: 's' })).toBe(true);
		expect(fits('sA', { do: 'createSubrace', parent: race, name: 'Aerdin', hex: x + 1 })).toBe(true);
		expect(fits('h6', { do: 'createRace', kind: 'orc', name: 'Morg', hex: y })).toBe(false);
		const orc = Object.values(t.state.races).find((r) => r.name === 'Morg')!.id;
		expect(fits('sJ', { do: 'catastrophe', name: 'Fire', climate: 'heat', hexes: [y] })).toBe(false);
		expect(fits('sJ', { do: 'commandRace', race: orc, task: 'city', hex: y, name: 'Ugrok' })).toBe(true);
		t.must('a', { do: 'ageWish', on: true });
		t.nextRound();
		t.until(second);
		const sub = Object.values(t.state.races).find((r) => r.name === 'Aerdin')!.id;
		expect(fits('sA', { do: 'commandRace', race: orc, task: 'war', other: race })).toBe(true);
		expect(fits('s7', { do: 'commandRace', race: orc, task: 'peace', other: race })).toBe(true);
		expect(fits('s5', { do: 'commandRace', race: orc, task: 'alliance', other: race })).toBe(false);
		expect(fits('s5', { do: 'commandRace', race: orc, task: 'alliance', other: sub })).toBe(true);
		expect(fits('s8', { do: 'align', target: { t: 'race', id: sub }, dir: -1 })).toBe(false);
		expect(fits('s8', { do: 'align', target, dir: -1 })).toBe(true);
		const cult = Object.values(t.state.orders).find((o) => o.by === first)!.id;
		expect(fits('s2', { do: 'commandOrder', order: cult, task: 'other', story: 's' })).toBe(true);
		expect(fits('s6', { do: 'catastrophe', name: 'Doom', climate: 'storm', hexes: [y] })).toBe(true);
		expect(fits('s10', { do: 'catastrophe', name: 'More', climate: 'frost', hexes: [y] })).toBe(true);
	});
	it('counts a prepared action once it has taken effect', () => {
		const t = start([['durations.shapeLand', 1]]);
		const id = t.turn;
		rich(t);
		t.must(id, act({ do: 'shapeLand', landmark: 'tree', name: 'Oak', hexes: [meadow(t)] }));
		lay(t, ['h5']);
		expect(matches(t.state, id)).toEqual([]);
		t.nextRound();
		t.until(id);
		if (Object.keys(t.state.pending).length) {
			t.nextRound();
			t.until(id);
		}
		lay(t, ['h5']);
		expect(matches(t.state, id)).toMatchObject([{ card: 'h5', power: 2 }]);
		t.must(id, { do: 'fulfil', card: 'h5' });
	});
	it('work alone and can be switched on or off in the middle of a game', () => {
		const t = new Table(1, ['a']).begin([...GOALS_ON, ...GODS_ON]);
		expect(t.state.goals!.row).toHaveLength(3);
		for (const on of [false, true]) {
			for (const k of ['gods', 'goals'])
				t.must('a', { do: 'propose', subject: { k: 'setting', path: `rules.${k}`, value: on } });
			t.nextRound();
			expect([!!t.state.gods, !!t.state.goals]).toEqual([on, on]);
		}
	});
});
