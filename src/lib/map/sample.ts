import type { Terrain } from '#lib/engine/catalog.ts';
import { emptyMap } from '#lib/engine/generator.ts';
import { wave } from './effects.ts';
import { Ground, isWater } from './ground.ts';
import { INK, type Look, R, rng, sheet, THEMES } from './ink.ts';
import { Layout } from './layout.ts';

const cache = new Map<string, string>();

/** Picture of a single terrain for lists. Drawn once per look. */
export function tile(terrain: Terrain, look: Look): string {
	const key = terrain + look;
	const old = cache.get(key);
	if (old) return old;
	const L = new Layout(3, 3, 10);
	const map = emptyMap(3, 3, 1, terrain, 'temperate');
	// Seen from close by, a gorge only shows with land beside it.
	if (terrain === 'canyon' || terrain === 'chasm')
		map.terrain = map.terrain.map((t, i) => (Math.floor(i / 3) === 1 ? t : 'grass'));
	const ground = new Ground(L, map, look, false);
	const [c, g] = sheet(R * 2, R * 2, 2);
	const [x, y] = [L.x[4], L.y[4]];
	g.translate(R - x, R - y);
	g.save();
	g.clip(L.plain([4], R - 1));
	ground.paint(g, x - R, y - R, R * 2, R * 2);
	if (isWater(terrain) && terrain !== 'floating')
		for (const [a, b] of terrain === 'reef'
			? [
					[-14, -22],
					[16, -14]
				]
			: [
					[-14, -16],
					[12, -4],
					[-10, 12],
					[14, 22]
				])
			wave(g, x + a, y + b, 1, 0.8, THEMES[look].ink);
	if (terrain === 'floating') {
		INK.isle(g, rng(1), THEMES[look], x - 11, y - 16, 0.9);
		INK.isle(g, rng(2), THEMES[look], x + 12, y + 8, 1.1);
	}
	g.restore();
	g.strokeStyle = THEMES[look].soft;
	g.lineWidth = 1.5;
	g.stroke(L.plain([4], R - 1));
	const url = c.toDataURL();
	cache.set(key, url);
	return url;
}
