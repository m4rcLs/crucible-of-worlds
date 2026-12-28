import { has, type Terrain } from './catalog.ts';
import { neighbours, zone } from './hex.ts';
import type { Tx } from './tx.ts';
import type { WorldMap } from './types.ts';

/** Whether two lands belong to the same region. All water does, whatever its kind. */
export const akin = (a: Terrain, b: Terrain) => a === b || (has(a, 'water') && has(b, 'water'));

/** The land a new name would cover: everything connected of the same kind that has no name yet. */
export function nameless(m: WorldMap, hex: number): number[] {
	const named = new Set(Object.values(m.places).flatMap((p) => (p.region ? p.hexes : [])));
	if (named.has(hex)) return [];
	return zone(m, hex, (i) => !named.has(i) && akin(m.terrain[i], m.terrain[hex]));
}

/**
 * After land has changed, named regions change with it. New land of the same kind beside a region joins it,
 * and what has become something else leaves it. Where two regions meet, both keep their names.
 */
export function regrow(tx: Tx, changed: number[], before: Terrain[]) {
	const m = tx.s.map!;
	const regions = new Map(
		Object.values(m.places).flatMap((p) => (p.region ? [[p.id, new Set(p.hexes)] as const] : []))
	);
	if (!regions.size) return;
	const touched = new Set<string>();
	const hit = new Set(changed);
	for (const [id, hexes] of regions) {
		const gone = changed.filter((h) => hexes.has(h) && !akin(before[h], m.terrain[h]));
		// A region that changes as a whole keeps its name.
		if (!gone.length || ![...hexes].some((h) => !hit.has(h) && gone.some((g) => akin(m.terrain[h], before[g]))))
			continue;
		gone.forEach((h) => hexes.delete(h));
		touched.add(id);
	}
	const owner = new Map([...regions].flatMap(([id, hexes]) => [...hexes].map((h) => [h, id] as const)));
	// Open water stays without a name, unless it is new. Otherwise a bay would swallow the ocean.
	const open = has(m.terrain[changed[0]], 'water')
		? changed
		: [...new Set(changed.flatMap((h) => zone(m, h, (i) => !owner.has(i) && akin(m.terrain[i], m.terrain[h]))))];
	const free = new Set(open.filter((h) => !owner.has(h)));
	for (let more = true; more;) {
		more = false;
		const joins: [number, string][] = [];
		for (const h of free) {
			const count = new Map<string, number>();
			for (const n of neighbours(m, h)) {
				const id = owner.get(n);
				if (id && akin(m.terrain[n], m.terrain[h])) count.set(id, (count.get(id) ?? 0) + 1);
			}
			const best = [...count].sort((a, b) => b[1] - a[1] || regions.get(b[0])!.size - regions.get(a[0])!.size)[0];
			if (best) joins.push([h, best[0]]);
		}
		// Step by step from the edge, so that two regions share what lies between them.
		for (const [h, id] of joins) {
			owner.set(h, id);
			regions.get(id)!.add(h);
			free.delete(h);
			touched.add(id);
			more = true;
		}
	}
	for (const id of touched) tx.set(`map.places.${id}.hexes`, [...regions.get(id)!]);
}
