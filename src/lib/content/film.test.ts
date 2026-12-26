import { describe, expect, test } from 'vitest';
import { newGame } from '#lib/engine/index.ts';
import { ages, INTRO, OUTRO, script, type Moment } from './film.ts';

const state = newGame('Test', 'en');
const history = (n: number, types: (i: number) => string[] = () => ['land']): Moment[] =>
	Array.from({ length: n }, (_, i) => ({
		round: i + 1,
		age: Math.floor((i * 3) / n),
		year: i * 100,
		events: types(i).map((type, k) => ({ type, seq: i * 10 + k, data: {} }) as any),
		state
	}));

describe('time-lapse', () => {
	test.each([
		[2, 15],
		[7, 30],
		[300, 15],
		[300, 60]
	])('%i rounds in %i seconds: starts with the first and ends with the last', (n, seconds) => {
		const past = history(n);
		const s = script(past, seconds);
		expect(s.scenes[0]).toMatchObject({ moment: past[0], from: INTRO });
		expect(s.scenes.at(-1)!.moment).toBe(past.at(-1));
		expect(s.end).toBe(seconds - OUTRO);
		const times = [...s.scenes.map((x) => x.from), s.end];
		for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThan(0.44);
		for (const l of s.lines) expect(l.to - l.from).toBeGreaterThan(2);
		expect(s.lines.at(-1)!.to).toBeCloseTo(s.end);
	});
	test('the greatest news of a stretch makes the headline, even from rounds that are skipped', () => {
		const s = script(
			history(200, (i) => (i === 101 ? ['land', 'catastrophe', 'age'] : ['endTurn', 'land'])),
			15
		);
		expect(s.lines.map((l) => l.event.type)).toContain('catastrophe');
		expect(s.lines.map((l) => l.event.type)).not.toContain('endTurn');
		expect(s.lines.map((l) => l.event.type)).not.toContain('age');
	});
	test('one picture for every age', () => {
		expect(ages(history(9)).map((m) => m.round)).toEqual([3, 6, 9]);
	});
});
