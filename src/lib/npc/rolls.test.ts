import { describe, expect, test } from 'vitest';
import { tempers } from '#lib/engine/catalog.ts';
import { FATES, named, seeded, TARGETS, TASKS } from '#lib/engine/index.ts';
import { costKeys } from '#lib/engine/settings.ts';
import { Table } from '#lib/engine/testing/table.ts';
import { t as tr } from '#lib/i18n.ts';
import { EVENTS, oracle, parts, ROLLS } from './rolls.ts';

describe('the tables for a game on paper', () => {
	test('have a line for every sum of two dice, and every line exists', () => {
		for (const x of tempers)
			for (const rows of ROLLS[x]) {
				expect(rows).toHaveLength(11);
				for (const line of rows) {
					const [key, task] = parts(line);
					expect(costKeys).toContain(key);
					if (TASKS[key]) expect(TASKS[key]).toContain(task);
					else expect(task).toBeUndefined();
				}
				// Something must always be possible, also in an empty world.
				expect(rows.some((l) => !TARGETS[parts(l)[0]] || ['event', 'catastrophe'].includes(parts(l)[0]))).toBe(true);
			}
		EVENTS.forEach((rows, age) => {
			expect(rows).toHaveLength(11);
			expect(new Set(rows).size).toBe(11);
			for (const key of rows) {
				expect(FATES[key]?.ages[age], key).toBeGreaterThan(0);
				// The texts have to do without a place or a name.
				for (const x of ['t', 'e']) expect(tr(`omen_${key}_${x}`)).not.toMatch(/omen_|\{|undefined/);
			}
		});
	});
	test('an NPC god without power does nothing', () => {
		const t = new Table(5, ['a']);
		t.must('a', { do: 'paper', on: true });
		t.must('a', { do: 'npc', name: 'Vesh', temper: 'smith' });
		t.must('a', { do: 'begin' });
		expect(oracle(t.state, Object.keys(t.state.seats)[1], 7, Math.random)).toBeNull();
	});
	test.each(tempers)('an NPC god with the temperament "%s" always finds something it can do', (temper) => {
		const t = new Table(5, ['a']);
		t.must('a', { do: 'paper', on: true });
		t.must('a', { do: 'npc', name: 'Vesh', temper });
		t.must('a', { do: 'begin' });
		const id = Object.keys(t.state.seats)[1];
		const random = seeded(7);
		const seen = new Set<string>();
		for (let round = 0; round < 24; round++) {
			t.must('a', { do: 'dice' });
			while (t.turn) {
				if (t.turn === id)
					for (let n = 0; n < 3; n++) {
						t.must('a', { do: 'power', seat: id, to: 40 });
						const sum = 2 + Math.floor(random() * 6) + Math.floor(random() * 6);
						const { deed } = oracle(t.state, id, sum, random)!;
						seen.add(deed.key);
						t.must('a', {
							do: 'deed',
							...deed,
							...(named(deed.key, deed.task) ? { name: `N${round}${n}` } : {}),
							kind: 'wall'
						});
					}
				t.must('a', { do: 'endTurn' });
			}
			if (round % 8 === 7 && round < 23) t.must('a', { do: 'age' });
		}
		expect(seen.size).toBeGreaterThan(6);
	});
});
