import { describe, expect, test } from 'vitest';
import { Table } from '#lib/engine/testing/table.ts';
import type { LogEntry } from '#lib/shared.ts';
import { fitting, ONLY, question, TOPICS } from './questions.ts';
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
		const all = fitting(t.state, list[0]);
		for (let i = 0; i < all.length; i++) asked.add(question(t.state, list, 'a', (k) => asked.has(k))!.key);
		expect(asked.size).toBe(all.length);
		expect(question(t.state, list, 'a', (k) => asked.has(k))).toBeNull();
		const story = list.map((e) => ({ ...e, data: { ...e.data, story: 'Once …' } }));
		expect(question(t.state, story, 'a', () => false)).toBeNull();
	});
	test('fit the world: nobody is asked about people where there are none', () => {
		const t = new Table(3, ['a', 'b']).begin();
		t.give(t.turn, 500);
		const [first, ...rest] = t.landHexes();
		const far = rest.at(-1)!;
		const shape = (action: object) => {
			t.must(t.turn, act(action));
			return t.events.findLast((e) => ['land', 'climate', 'race'].includes(e.type)) as LogEntry;
		};
		const climate = (hex: number) => shape({ do: 'shapeClimate', climate: 'drought', hexes: [hex] });
		const empty = fitting(t.state, climate(first));
		// "Who has to change their life now?" needs somebody who lives there.
		expect(empty).not.toContain('ask_climate_1');
		expect(empty).toContain('ask_climate_6');
		expect(fitting(t.state, shape({ do: 'shapeLand', terrain: 'forest', hexes: [far] }))).toContain('ask_land_6');

		const race = shape({ do: 'createRace', kind: 'elf', name: 'Ilvanora', hex: first });
		expect(fitting(t.state, race)).not.toContain('ask_race_9');
		expect(fitting(t.state, race)).not.toContain('ask_race_7');
		const near = t.events.find((e) => e.type === 'climate') as LogEntry;
		expect(fitting(t.state, near)).toContain('ask_climate_1');
		const away = climate(far);
		expect(fitting(t.state, away)).not.toContain('ask_climate_1');
	});
	test('only the slain have a grave', () => {
		const { t } = told();
		const fate = (x: string) =>
			fitting(t.state, { type: 'fate', data: { fate: x, hex: 1, name: 'Ilva' } } as unknown as LogEntry);
		expect(fate('spare')).toEqual([]);
		expect(fate('slay')).toHaveLength(TOPICS.death);
	});
	test('every condition belongs to a question', () => {
		for (const k of Object.keys(ONLY)) {
			const [topic, n] = k.split('_');
			expect(Number(n), k).toBeLessThanOrEqual(TOPICS[topic as 'race']);
		}
	});
	test('an answer does not get in the way of taking the action back', () => {
		const { t } = told();
		const e = t.events.at(-1)!;
		t.must('b', { do: 'story', seq: e.seq, text: 'It began with a song.' });
		t.must('b', { do: 'undo' });
		expect(Object.values(t.state.races)[0].align).toBe(0);
	});
});
