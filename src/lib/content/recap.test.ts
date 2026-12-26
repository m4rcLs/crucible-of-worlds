import { describe, expect, test } from 'vitest';
import { Table } from '#lib/engine/testing/table.ts';
import { question, TOPICS } from './questions.ts';
import { creations, recap } from './recap.ts';

const act = (action: object) => ({ do: 'act', action });
/** Ann has a people, and Ben turns it towards chaos. */
function told() {
	const t = new Table(3, ['a', 'b']).begin();
	const turnOf = (p: string) => {
		for (let i = 0; i < 6 && t.turn !== p; i++) t.must(t.turn, { do: 'endTurn' });
		t.give(p, 500);
	};
	turnOf('a');
	const hexes = t.landHexes();
	t.must('a', act({ do: 'createRace', kind: 'elf', name: 'Ilvanora', hex: hexes[0] }));
	const since = t.events.at(-1)!.seq;
	turnOf('b');
	for (const h of hexes.slice(8, 20)) t.send('b', act({ do: 'shapeLand', terrain: 'forest', hexes: [h] }));
	const race = Object.values(t.state.races)[0];
	t.must('b', act({ do: 'align', target: { t: 'race', id: race.id }, dir: -1, reason: 'whispers' }));
	return { t, since };
}

describe('while you were away', () => {
	test('names what concerns your creations, and only what the others did', () => {
		const { t, since } = told();
		expect(creations(t.state, 'a').map((x) => x.name)).toContain('Ilvanora');
		const r = recap(t.state, t.events, 'a', since, 3);
		expect(r.lines).toHaveLength(3);
		expect(r.more).toBeGreaterThan(0);
		expect(r.lines.every((x) => x.e.seat !== 'a' && x.e.seq > since)).toBe(true);
		expect(r.lines.filter((x) => x.mine).map((x) => x.e.type)).toEqual(['align']);
		expect(r.lines.map((x) => x.e.seq)).toEqual(r.lines.map((x) => x.e.seq).toSorted((a, b) => a - b));
	});
	test('has nothing to tell when nothing happened', () => {
		const { t } = told();
		expect(recap(t.state, t.events, 'a', t.events.at(-1)!.seq).lines).toEqual([]);
	});
});

describe('story questions', () => {
	test('ask about own deeds and about what others did to your creations', () => {
		const { t, since } = told();
		const own = question(t.state, t.events, 'b', () => false);
		expect(own).toMatchObject({ foreign: false, e: { type: 'align' } });
		const other = question(
			t.state,
			t.events.filter((e) => e.seq > since),
			'a',
			() => false
		);
		expect(other).toMatchObject({ foreign: true, e: { type: 'align' } });
	});
	test('never repeat, and stay away from entries that already have a story', () => {
		const { t } = told();
		const asked = new Set<string>();
		const list = t.events.filter((e) => e.type === 'race');
		for (let i = 0; i < TOPICS.race; i++) asked.add(question(t.state, list, 'a', (k) => asked.has(k))!.key);
		expect(asked.size).toBe(TOPICS.race);
		expect(question(t.state, list, 'a', (k) => asked.has(k))).toBeNull();
		const story = list.map((e) => ({ ...e, data: { ...e.data, story: 'Once …' } }));
		expect(question(t.state, story, 'a', () => false)).toBeNull();
	});
	test('an answer does not get in the way of taking the action back', () => {
		const { t } = told();
		const e = t.events.at(-1)!;
		t.must('b', { do: 'story', seq: e.seq, text: 'It began with a song.' });
		t.must('b', { do: 'undo' });
		expect(Object.values(t.state.races)[0].align).toBe(0);
	});
});
