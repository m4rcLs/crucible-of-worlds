import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Layout, type Point } from './layout.ts';

/** Only notes the lines, since there is no drawing outside a browser. */
class Lines {
	loops: Point[][] = [];
	moveTo(x: number, y: number) {
		this.loops.push([[x, y]]);
	}
	lineTo(x: number, y: number) {
		this.loops.at(-1)!.push([x, y]);
	}
	closePath() {}
}
beforeAll(() => void vi.stubGlobal('Path2D', Lines));
afterAll(() => void vi.unstubAllGlobals());

const area = (p: Point[]) =>
	p.reduce((n, [x, y], i) => {
		const [u, v] = p[(i + 1) % p.length];
		return n + (x * v - u * y) / 2;
	}, 0);
const covered = (L: Layout, hexes: number[], how: 'path' | 'outline') =>
	(L[how](hexes) as unknown as Lines).loops.reduce((n, p) => n + area(p), 0);

it('draws a line around hexes that covers the same land as the hexes themselves', () => {
	const L = new Layout(12, 9);
	const all = Array.from({ length: L.n }, (_, i) => i);
	const middle = 4 * 12 + 5;
	const groups: [number[], number][] = [
		[all, 1],
		[[middle], 1],
		// A ring has a line outside and one around its hole.
		[L.near[middle], 2],
		[[0, 50, 107], 3],
		[all.filter((i) => i % 5 && i % 7), -1]
	];
	for (const [hexes, loops] of groups) {
		const line = L.outline(hexes) as unknown as Lines;
		if (loops > 0) expect(line.loops).toHaveLength(loops);
		for (const p of line.loops) expect(p.at(-1)).toEqual(p[0]);
		expect(covered(L, hexes, 'outline')).toBeCloseTo(covered(L, hexes, 'path'), 3);
	}
});
