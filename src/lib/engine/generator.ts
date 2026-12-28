import { createNoise2D } from 'simplex-noise';
import { mix } from './biomes.ts';
import type { Climate, Terrain } from './catalog.ts';
import { neighbours } from './hex.ts';
import type { Game, GenSettings, WorldMap } from './types.ts';

/** Repeatable random numbers (mulberry32): same seed, same world. */
export function seeded(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function emptyMap(w: number, h: number, seed: number, terrain: Terrain, climate: Climate): WorldMap {
	const n = w * h;
	return {
		w,
		h,
		seed,
		terrain: Array(n).fill(terrain),
		climate: Array(n).fill(climate),
		align: Array(n).fill(0),
		owner: Array(n).fill(null),
		shaped: Array(n).fill(null),
		rivers: {},
		places: {}
	};
}

export function generate(s: Pick<Game, 'settings' | 'lands'>, gen: GenSettings): WorldMap {
	const { w, h } = s.settings.map;
	const ok = s.lands.terrains;
	const m = emptyMap(w, h, gen.seed, s.lands.terrain, s.lands.climate);
	if (gen.template === 'blank') return m;
	const rnd = seeded(gen.seed);
	const noise = createNoise2D(rnd);
	const fine = createNoise2D(rnd);
	const ridge = createNoise2D(rnd);
	const land = s.lands.terrain;
	const sea: Terrain | undefined = ok.sea ? 'sea' : ok.coast ? 'coast' : ok.lake ? 'lake' : undefined;
	if (!sea) return m;

	const spot = (x: number, y: number, cx: number, cy: number, r: number) =>
		1 - Math.hypot((x - cx) / r, (y - cy) / (r * 0.95)) ** 2;
	const islands = Array.from({ length: 9 }, () => [0.12 + rnd() * 0.76, 0.12 + rnd() * 0.76, 0.12 + rnd() * 0.1]);
	const shift = (rnd() - 0.5) * 0.16;
	const form = (x: number, y: number): number => {
		switch (gen.template) {
			case 'one':
				return spot(x, y, 0.5, 0.5, 0.56) * 1.5;
			case 'two':
				return Math.max(spot(x, y, 0.25, 0.5 + shift, 0.33), spot(x, y, 0.76, 0.5 - shift, 0.32)) * 1.5;
			case 'islands':
				return Math.max(-0.7, ...islands.map(([a, b, r]) => spot(x, y, a, b, r))) * 1.1;
			case 'inland':
				return -spot(x, y, 0.5, 0.5, 0.38) * 1.4;
			default:
				return 0.25 - Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) ** 3 * 8;
		}
	};
	const rough = gen.rough / 100;
	const height = m.terrain.map((_, i) => {
		const x = (i % w) + (Math.floor(i / w) & 1) / 2;
		const y = Math.floor(i / w) * 0.87;
		const n = noise(x / 13, y / 13) * 0.6 + fine(x / 5, y / 5) * (0.15 + rough * 0.5);
		return form(x / w, y / (h * 0.87)) + n;
	});
	// The share of land is met exactly, whatever the template.
	const level = [...height].sort((a, b) => b - a)[
		Math.min(height.length - 1, Math.round((height.length * gen.land) / 100))
	];
	const isLand = height.map((v) => v > level);
	isLand.forEach((v, i) => {
		if (!v) m.terrain[i] = sea;
		else if (land === sea || land === 'sea') m.terrain[i] = ok.grass ? 'grass' : land;
	});
	// Single holes and specks look like mistakes.
	for (let i = 0; i < isLand.length; i++) {
		const near = neighbours(m, i);
		if (!isLand[i] && near.every((n) => isLand[n]) && ok.lake) m.terrain[i] = 'lake';
	}
	if (ok.coast)
		for (let i = 0; i < isLand.length; i++)
			if (m.terrain[i] === 'sea' && neighbours(m, i).some((n) => isLand[n])) m.terrain[i] = 'coast';

	const inner = [...isLand.keys()].filter((i) => isLand[i] && neighbours(m, i).filter((n) => isLand[n]).length >= 5);
	const high = [...inner].sort((a, b) => {
		const r = (i: number) => {
			const x = i % w;
			const y = Math.floor(i / w);
			return 1 - Math.abs(ridge(x / 11, y / 11)) + height[i] * 0.25;
		};
		return r(b) - r(a);
	});
	const count = Math.round((inner.length * gen.mountains) / 100);
	high.slice(0, count).forEach((i, n) => {
		m.terrain[i] = n < count * 0.55 && ok.mountains ? 'mountains' : ok.hills ? 'hills' : m.terrain[i];
	});

	const plain = land === sea || land === 'sea' ? (ok.grass ? 'grass' : land) : land;
	mix(m, plain, ok, gen.mixed ?? 0, seeded(gen.seed ^ 0x5bd1e995));

	const water = (i: number) => m.terrain[i] === 'sea' || m.terrain[i] === 'coast' || m.terrain[i] === 'lake';
	const sources = high.length ? high.slice(0, Math.max(count, 12)) : inner;
	const used = new Set<number>();
	for (let r = 0; r < gen.rivers && sources.length; r++) {
		let at = sources[Math.floor(rnd() * sources.length)];
		if (used.has(at)) continue;
		const path = [at];
		for (let k = 0; k < 40; k++) {
			const next = neighbours(m, at)
				.filter((n) => !path.includes(n) && !used.has(n))
				.sort((a, b) => height[a] - height[b])[0];
			if (next === undefined) break;
			path.push(next);
			at = next;
			if (water(next)) break;
		}
		if (path.length > 2 && water(path.at(-1)!)) {
			path.forEach((p) => used.add(p));
			const id = `g${r}`;
			m.rivers[id] = { id, name: '', hexes: path };
		}
	}
	return m;
}
