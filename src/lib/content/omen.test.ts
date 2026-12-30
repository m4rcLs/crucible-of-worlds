import { describe, expect, test } from 'vitest';
import { playNpcs, watched, whole } from '#lib/npc/testing.ts';
import { sentence } from './chronicle.ts';
import { omenTarget, omenText, placed, unrest } from './omen.ts';

describe('events of the Director in words', () => {
	test('every sentence of whole worlds is complete in both languages', { timeout: 60_000 }, () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 6; seed++) {
			const t = watched(
				seed,
				['mother', 'warlord', 'trickster'],
				[
					['turns.director', 'gambler'],
					['rules.citySize', true],
					['rules.avatars', true]
				]
			);
			playNpcs(t);
			whole(t, 6);
			for (const e of t.events.filter((e) => e.type.startsWith('omen')))
				for (const lang of ['en', 'de'] as const) {
					seen.add(`${e.type} ${e.data.key}`);
					const words = [sentence(e, t.state, lang), omenTarget(e.data, lang)];
					if (e.type === 'omen') words.push(...(['t', 'a', 'e'] as const).map((x) => omenText(e.data, x, lang)));
					for (const w of words) {
						expect(w.trim(), `${e.type} ${e.data.key}`).not.toBe('');
						expect(w, `${e.type} ${e.data.key}`).not.toMatch(
							/undefined|null|NaN|[{}]|\bomen_|\bplace_|\bhit_| {2}| [.,]/
						);
					}
				}
		}
		expect(seen.size).toBeGreaterThan(30);
	});
	test('places without a name are described by direction', () => {
		expect(placed({ k: 'wild', at: 'c' }, 'en')).toBe('in the middle of the world');
		expect(placed(undefined)).toBe('');
	});
	test('the mood of the world has three steps', () => {
		expect([0, 2, 3, 5, 6, 10].map(unrest)).toEqual([0, 0, 1, 1, 2, 2]);
	});
});
