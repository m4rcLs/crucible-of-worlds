import type { WorldMap } from '#lib/engine/types.ts';
import { type Ctx, hash, rng, TAU, type Theme } from './ink.ts';
import { type Layout, type Point, split } from './layout.ts';

/** Canyons and chasms that belong together, as one shape that grows with its land. */
export interface Gorge {
	kind: 'canyon' | 'chasm';
	hexes: number[];
	/** Lines from hex to hex. */
	body: Path2D;
	/** The area between any three of them. */
	area: Path2D;
	/** Short lines down the cliffs. Only their outer ends stay visible. */
	cliff: Path2D;
	/** The same, a little beyond the edge. */
	brink: Path2D;
	/** The water at the bottom: the longest way through. */
	water: Path2D | null;
}

/** Half the width of a gorge. */
const WALL = 22;

export function gorges(L: Layout, map: WorldMap): Gorge[] {
	const seen = new Set<number>();
	const out: Gorge[] = [];
	const at = (h: number): Point => {
		const q = rng(h * 53 + 17);
		return [L.x[h] + (q() - 0.5) * 14, L.y[h] + (q() - 0.5) * 12];
	};
	const between = (a: number, b: number): Point[] => {
		if (a > b) return between(b, a).reverse();
		const q = rng(hash(`${a}-${b}`));
		return split(split([at(a), at(b)], q, 0.16), q, 0.2);
	};
	map.terrain.forEach((kind, start) => {
		if ((kind !== 'canyon' && kind !== 'chasm') || seen.has(start)) return;
		const hexes = [start];
		seen.add(start);
		for (const h of hexes)
			for (const n of L.near[h])
				if (!seen.has(n) && map.terrain[n] === kind) {
					seen.add(n);
					hexes.push(n);
				}
		if (hexes.length < 2) return;
		const all = new Set(hexes);
		const [body, area, cliff, brink] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
		const add = (to: Path2D, p: Point[], first = true) =>
			p.forEach((a, i) => (i || !first ? to.lineTo(...a) : to.moveTo(...a)));
		const tick = (x: number, y: number, a: number) => {
			for (const [to, r] of [
				[cliff, WALL],
				[brink, WALL + 7]
			] as const) {
				if (to === brink && Math.round(x + y + a * 40) % 2) continue;
				to.moveTo(x, y);
				to.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
			}
		};
		for (const h of hexes) for (let i = 0; i < 40; i++) tick(...at(h), (i * TAU) / 40);
		for (const h of hexes)
			for (const n of L.near[h]) {
				if (n < h || !all.has(n)) continue;
				const line = between(h, n);
				add(body, line);
				for (let i = 1; i < line.length; i++) {
					const [[x0, y0], [x1, y1]] = [line[i - 1], line[i]];
					const long = Math.hypot(x1 - x0, y1 - y0);
					const a = Math.atan2(y1 - y0, x1 - x0) + TAU / 4;
					for (let d = 0; d < long; d += 3.4)
						for (const side of [0, Math.PI]) tick(x0 + ((x1 - x0) * d) / long, y0 + ((y1 - y0) * d) / long, a + side);
				}
				for (const o of L.near[n]) {
					if (o < n || !all.has(o) || !L.near[h].includes(o)) continue;
					add(area, between(h, n));
					add(area, between(n, o), false);
					add(area, between(o, h), false);
					area.closePath();
				}
			}
		out.push({
			kind,
			hexes,
			body,
			area,
			cliff,
			brink,
			water: kind === 'canyon' ? stream(longest(L, all, start), between) : null
		});
	});
	return out;
}
/** From one end to the other: the hex farthest from any hex is an end, and the one farthest from it the other. */
function longest(L: Layout, all: Set<number>, start: number): number[] {
	const walk = (from: number) => {
		const back = new Map<number, number>([[from, -1]]);
		const queue = [from];
		for (const h of queue)
			for (const n of L.near[h])
				if (all.has(n) && !back.has(n)) {
					back.set(n, h);
					queue.push(n);
				}
		return { end: queue[queue.length - 1], back };
	};
	const { end, back } = walk(walk(start).end);
	const way: number[] = [];
	for (let h = end; h >= 0; h = back.get(h)!) way.push(h);
	return way;
}
function stream(way: number[], between: (a: number, b: number) => Point[]): Path2D {
	const p = way.slice(1).flatMap((h, i) => between(way[i], h).slice(i ? 1 : 0));
	const line = new Path2D();
	line.moveTo(...p[0]);
	for (let i = 1; i < p.length - 1; i++)
		line.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
	line.lineTo(...p[p.length - 1]);
	return line;
}

export function drawGorge(g: Ctx, T: Theme, x: Gorge) {
	const deep = x.kind === 'chasm';
	const tone = deep
		? T.par
			? ['#8a6a48', '#5b3d24', '#3b2716']
			: ['#8b7f88', '#544c5c', '#2a2530']
		: T.par
			? ['#e0c79a', '#d0b07c', '#f0e2c2']
			: ['#d9a176', '#bd7d50', '#a5673f'];
	const layer = (width: number, color: string) => {
		g.lineWidth = width;
		g.strokeStyle = g.fillStyle = color;
		g.stroke(x.body);
		g.fill(x.area);
	};
	g.save();
	g.lineCap = g.lineJoin = 'round';
	// Short strokes outside the edge show where the land breaks off.
	g.lineWidth = 0.9;
	g.strokeStyle = T.soft;
	g.stroke(x.brink);
	layer(47, T.ink);
	layer(44, tone[0]);
	g.lineWidth = 0.8;
	g.strokeStyle = T.ink;
	g.stroke(x.cliff);
	layer(deep ? 33 : 31, T.ink);
	layer(deep ? 31 : 29, tone[1]);
	layer(deep ? 19 : 17, tone[2]);
	if (x.water) {
		g.lineWidth = 6;
		g.strokeStyle = T.ink;
		g.stroke(x.water);
		g.lineWidth = 3.8;
		g.strokeStyle = T.par ? T.paper : '#8fc0d6';
		g.stroke(x.water);
	}
	g.restore();
}
