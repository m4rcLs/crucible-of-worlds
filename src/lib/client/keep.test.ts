import { expect, test } from 'vitest';
import { keep } from './keep.ts';

test('unchanged parts stay the very same', () => {
	const old = { map: { terrain: ['sea', 'grass'], rivers: { a: { hexes: [1, 2] } } }, round: 3, gone: null };
	const now = keep(old, { ...structuredClone(old), round: 2 });
	expect(now).toEqual({ ...old, round: 2 });
	expect(now.map).toBe(old.map);
	expect(keep(old, structuredClone(old))).toBe(old);
});
test('what differs is taken over', () => {
	const old = { a: [1, 2, 3], b: { x: 1, y: { z: 1 } }, c: {} as object };
	const next = { a: [1, 2], b: { x: 1, y: { z: 2 } }, c: [] };
	const now = keep(old, structuredClone(next));
	expect(now).toEqual(next);
	expect(old.b.y.z).toBe(1);
	expect(keep({ a: undefined }, { b: undefined })).toEqual({ b: undefined });
});
