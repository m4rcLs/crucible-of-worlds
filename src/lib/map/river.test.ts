import { expect, test } from 'vitest';
import type { Terrain } from '#lib/engine/catalog.ts';
import { course } from './river.ts';

/** A strip of land five hexes wide and three high, with water where asked. */
const land = (...water: number[]) => ({
	w: 5,
	h: 3,
	terrain: Array.from({ length: 15 }, (_, i): Terrain => (water.includes(i) ? 'sea' : 'grass'))
});
test('a river beside the sea flows into it, straight on if possible', () => {
	expect(course(land(9, 4, 14), [6, 7, 8])).toEqual([6, 7, 8, 9]);
	expect(course(land(4), [6, 7, 8])).toEqual([6, 7, 8, 4]);
});
test('drawn from the shore, it is joined at that end', () => {
	expect(course(land(5), [6, 7, 8])).toEqual([5, 6, 7, 8]);
});
test('a river that already reaches water or lies inland stays as it is', () => {
	expect(course(land(9), [7, 8, 9])).toEqual([7, 8, 9]);
	expect(course(land(), [6, 7, 8])).toEqual([6, 7, 8]);
});
