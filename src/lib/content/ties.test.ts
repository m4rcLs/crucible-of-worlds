import { expect, test } from 'vitest';
import { newGame, type Game, type Race } from '#lib/engine/index.ts';
import { ties } from './ties.ts';

function world(n: number, relate: (r: Record<string, Race>) => void = () => {}): Game {
	const s = newGame('Test', 'en');
	for (let i = 1; i <= n; i++)
		s.races[`r${i}`] = {
			id: `r${i}`,
			name: `People ${i}`,
			gone: false,
			parent: null,
			relations: {}
		} as unknown as Race;
	relate(s.races);
	return s;
}

test('every tie appears once, and wars of vanished peoples do not', () => {
	const s = world(4, (r) => {
		r.r2.parent = 'r1';
		r.r1.relations = { r3: 'war', r4: 'alliance' };
		r.r3.relations = { r1: 'war' };
		r.r4.relations = { r1: 'alliance' };
		r.r4.gone = true;
	});
	expect(ties(s, 600, 400).ties).toEqual([
		{ a: 'r1', b: 'r3', kind: 'war' },
		{ a: 'r1', b: 'r2', kind: 'descent' }
	]);
});
test('peoples stay inside the picture and never cover each other', () => {
	for (const n of [1, 2, 5, 12]) {
		const s = world(n, (r) => {
			for (let i = 2; i <= n; i += 2) r[`r${i}`].parent = 'r1';
		});
		const { nodes } = ties(s, 560, 150 + n * 34);
		expect(nodes).toHaveLength(n);
		for (const a of nodes) {
			expect(a.x - a.r).toBeGreaterThanOrEqual(0);
			expect(a.x + a.r).toBeLessThanOrEqual(560);
			expect(a.y + a.r + 17).toBeLessThanOrEqual(Math.max(240, 150 + n * 34));
			for (const b of nodes) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
		}
		expect(ties(s, 560, 150 + n * 34).nodes).toEqual(nodes);
	}
});
