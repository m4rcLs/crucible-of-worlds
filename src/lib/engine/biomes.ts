import { createNoise2D } from 'simplex-noise';
import { has, type Terrain, terrains } from './catalog.ts';

/** Warmth and moisture each land likes best, from 0 to 1. Lands left out never appear by themselves. */
const LIKES: Partial<Record<Terrain, [number, number]>> = {
	grass: [0.5, 0.5],
	forest: [0.42, 0.66],
	woodhills: [0.3, 0.55],
	hills: [0.45, 0.36],
	steppe: [0.62, 0.32],
	desert: [0.9, 0.1],
	canyon: [0.8, 0.22],
	jungle: [0.9, 0.86],
	swamp: [0.62, 0.86],
	tundra: [0.12, 0.42],
	glacier: [0.02, 0.8],
	salt: [0.78, 0.02],
	waste: [0.55, 0.06],
	enchanted: [0.3, 0.9],
	mushroom: [0.76, 0.68],
	crystal: [0.14, 0.1]
};

/**
 * Covers a share of the open land with lands that suit each other: cold ones in the north, wet ones beside wet ones.
 * It has random numbers of its own, so that the rest of the map stays the same.
 */
export function mix(
	m: { w: number; h: number; terrain: Terrain[] },
	base: Terrain,
	allowed: Record<Terrain, boolean>,
	percent: number,
	rnd: () => number
) {
	const list = terrains.filter((t) => t !== base && allowed[t] && LIKES[t] && !has(t, 'water'));
	if (!percent || !list.length) return;
	const [where, warm, moist, odd] = [0, 1, 2, 3].map(() => createNoise2D(rnd));
	const open = m.terrain.flatMap((t, i) => (t === base ? [i] : []));
	const at = (i: number): [number, number] => {
		const y = Math.floor(i / m.w);
		return [(i % m.w) + (y & 1) / 2, y * 0.87];
	};
	// The highest places of a soft landscape are connected patches, and the share is met exactly.
	const rank = new Map(open.map((i) => [i, where(at(i)[0] / 9, at(i)[1] / 9) + odd(at(i)[0] / 4, at(i)[1] / 4) * 0.2]));
	open.sort((a, b) => rank.get(b)! - rank.get(a)!);
	const chosen = open.slice(0, Math.round((open.length * percent) / 100));
	const south = rnd() < 0.5 ? 1 : 0;
	/** Spreads the values evenly, so that no land is much rarer than others. */
	const even = (f: (i: number) => number) => {
		const v = [...open].map((i) => [i, f(i)] as const).sort((a, b) => a[1] - b[1]);
		return new Map(v.map(([i], n) => [i, n / Math.max(1, v.length - 1)]));
	};
	const heat = even((i) => {
		const north = Math.floor(i / m.w) / m.h;
		return (south ? north : 1 - north) * 1.1 + warm(at(i)[0] / 16, at(i)[1] / 16) * 0.5;
	});
	const water = even((i) => moist(at(i)[0] / 11, at(i)[1] / 11));
	for (const i of chosen) {
		const [a, b] = [heat.get(i)!, water.get(i)!];
		const far = (t: Terrain) => Math.hypot(a - LIKES[t]![0], b - LIKES[t]![1]) + (has(t, 'fantasy') ? 0.06 : 0);
		m.terrain[i] = list.reduce((x, y) => (far(y) < far(x) ? y : x));
	}
}
