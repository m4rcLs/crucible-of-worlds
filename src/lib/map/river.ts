import { has, type Terrain } from '#lib/engine/catalog.ts';
import { neighbours } from '#lib/engine/hex.ts';

type Land = { w: number; h: number; terrain: Terrain[] };
const wet = (m: Land, h: number) => has(m.terrain[h], 'water');

/**
 * The way a river takes on the drawing. If it stops right beside the sea or a lake, it goes on into the water.
 * Of several shores it takes the one that lies most nearly straight ahead.
 */
export function course(m: Land, hexes: number[]): number[] {
	if (hexes.length < 2 || wet(m, hexes[0]) || wet(m, hexes[hexes.length - 1])) return hexes;
	const x = (h: number) => (h % m.w) + (Math.floor(h / m.w) & 1) / 2;
	const y = (h: number) => Math.floor(h / m.w) * 0.866;
	const mouth = (end: number, before: number) => {
		const ahead = (n: number) => (x(n) - x(end)) * (x(end) - x(before)) + (y(n) - y(end)) * (y(end) - y(before));
		return neighbours(m, end)
			.filter((n) => wet(m, n))
			.sort((a, b) => ahead(b) - ahead(a))[0];
	};
	const last = mouth(hexes[hexes.length - 1], hexes[hexes.length - 2]);
	if (last !== undefined) return [...hexes, last];
	// Drawn the other way round, from the shore up into the land.
	const first = mouth(hexes[0], hexes[1]);
	return first === undefined ? hexes : [first, ...hexes];
}
