import { describe, expect, test } from 'vitest';
import { seeded } from '#lib/engine/generator.ts';
import { decent, one, readable, styles, suggest, type NameKind } from './index.ts';

const simple = ['person', 'place', 'people'] as const;

describe('naming styles', () => {
	test('there are 24, described in both languages', () => {
		expect(styles).toHaveLength(24);
		for (const s of styles) {
			expect(s.name.en && s.name.de && s.about.en && s.about.de).toBeTruthy();
			expect(s.id).toMatch(/^[a-z]{1,20}$/);
		}
	});
	test.each(styles.map((s) => [s.id]))('%s gives many readable names', (style) => {
		const r = seeded(7);
		const least = { person: 800, place: 900, people: 150 };
		for (const kind of simple) {
			const names = Array.from({ length: 10_000 }, () => one({ kind, style, lang: 'en' }, r));
			expect(new Set(names).size, kind).toBeGreaterThan(least[kind]);
			const bad = names.filter(
				(n) => n.length < 3 || n.length > 24 || /(.)\1\1/i.test(n) || !decent(n) || !readable(n)
			);
			expect(bad.slice(0, 10), kind).toHaveLength(0);
		}
	});
});

test('described names work in both languages', () => {
	const kinds: NameKind[] = [
		'sea',
		'mountains',
		'forest',
		'desert',
		'river',
		'land',
		'order',
		'army',
		'artifact',
		'world',
		'disaster',
		'wonder',
		'building',
		'epithet',
		'advance',
		'war',
		'ships'
	];
	const r = seeded(3);
	for (const lang of ['en', 'de'] as const)
		for (const kind of kinds)
			for (let i = 0; i < 300; i++) {
				const n = one({ kind, style: 'mixed', lang }, r);
				expect(n).not.toMatch(/undefined|[{}]/);
				expect(n.length).toBeLessThan(60);
			}
});

test('three different suggestions that are not taken', () => {
	const r = seeded(11);
	const first = suggest({ kind: 'place', style: 'norse', lang: 'en' }, 3, r);
	expect(first).toHaveLength(3);
	expect(new Set(first.map((x) => x.slice(0, 2).toLowerCase())).size).toBe(3);
	const again = suggest({ kind: 'place', style: 'norse', lang: 'en', used: first }, 3, seeded(11));
	expect(again.some((x) => first.includes(x))).toBe(false);
});
