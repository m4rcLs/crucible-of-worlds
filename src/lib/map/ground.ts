import type { Terrain } from '#lib/engine/catalog.ts';
import { has } from '#lib/engine/catalog.ts';
import type { WorldMap } from '#lib/engine/types.ts';
import { Chunks, type Rect } from './chunks.ts';
import { COL, type Ctx, hash, HW, INK, type Look, R, rng, sheet, SYM, type Theme, THEMES } from './ink.ts';
import type { Layout } from './layout.ts';
import { drawGorge, type Gorge, gorges } from './gorge.ts';
import { course } from './river.ts';

export const isWater = (t: Terrain) => has(t, 'water') || t === 'floating';
const WASH = 0.14;

/** The landscape without anything that moves. Painted once in square pieces and kept until something changes. */
export class Ground {
	readonly L: Layout;
	private map: WorldMap;
	private T: Theme;
	private grid = true;
	private chunks = new Chunks({
		paint: (g, x, y, size) => this.paint(g, x, y, size, size),
		rough: (g, x, y, size) => this.rough(g, x, y, size),
		solid: true
	});
	private deep: Gorge[] = [];
	private spots = new Map<string, [number, number, number][]>();
	private water!: HTMLCanvasElement;
	private land!: HTMLCanvasElement;
	private paper!: CanvasPattern | null;

	constructor(L: Layout, map: WorldMap, look: Look, grid: boolean) {
		this.L = L;
		this.map = map;
		this.T = THEMES[look];
		this.grid = grid;
		this.deep = gorges(L, map);
		this.texture();
		this.wash();
	}
	setLook(look: Look, grid: boolean) {
		if (this.T === THEMES[look] && this.grid === grid) return;
		this.T = THEMES[look];
		this.grid = grid;
		this.chunks.clear();
		this.texture();
		this.wash();
	}
	setMap(map: WorldMap) {
		const old = this.map;
		this.map = map;
		if (old.terrain === map.terrain && old.rivers === map.rivers) return;
		const hit = new Set<number>();
		if (old.terrain !== map.terrain) {
			map.terrain.forEach((t, i) => t !== old.terrain[i] && hit.add(i));
			if (hit.size) this.wash();
			// A gorge changes as a whole when its land grows or shrinks.
			const before = this.deep;
			this.deep = gorges(this.L, map);
			const same = (a: Gorge, b: Gorge) => a.kind === b.kind && a.hexes.join() === b.hexes.join();
			for (const x of before) if (!this.deep.some((y) => same(x, y))) x.hexes.forEach((h) => hit.add(h));
			for (const x of this.deep) if (!before.some((y) => same(x, y))) x.hexes.forEach((h) => hit.add(h));
		}
		if (old.rivers !== map.rivers)
			for (const r of [...Object.values(old.rivers), ...Object.values(map.rivers)])
				if (old.rivers[r.id]?.hexes !== map.rivers[r.id]?.hexes) r.hexes.forEach((h) => hit.add(h));
		this.chunks.touch(
			[...hit].map((h) => [this.L.x[h], this.L.y[h]]),
			130
		);
	}
	private texture() {
		const [c, g] = sheet(512, 512, 1);
		const q = rng(5);
		g.fillStyle = this.T.paper;
		g.fillRect(0, 0, 512, 512);
		g.fillStyle = this.T.par ? 'rgba(90,60,25,.16)' : 'rgba(70,60,50,.07)';
		for (let i = 0; i < 1600; i++) g.fillRect(q() * 512, q() * 512, 1, 1);
		this.paper = g.createPattern(c, 'repeat');
	}
	/** Soft watercolour, painted very small and enlarged. */
	private wash() {
		const { L, map } = this;
		const [a, x] = sheet(L.width, L.height, WASH);
		const [b, y] = sheet(L.width, L.height, WASH);
		for (let i = 0; i < L.n; i++) {
			const t = map.terrain[i];
			const p = L.path([i]);
			x.fillStyle = x.strokeStyle = COL[t];
			x.lineWidth = 3;
			x.fill(p);
			x.stroke(p);
			const shore = isWater(t) ? L.near[i].find((n) => !isWater(map.terrain[n])) : i;
			if (shore === undefined) continue;
			y.fillStyle = y.strokeStyle = COL[map.terrain[shore]];
			y.lineWidth = 3;
			y.fill(p);
			y.stroke(p);
		}
		this.water = a;
		this.land = b;
	}
	/** Positions of the symbols in one hex. They depend only on the hex and its neighbours. */
	private local(i: number): [number, number, number][] {
		const t = this.map.terrain[i];
		const key = t + i;
		const known = this.spots.get(key);
		if (known) return known;
		const out: [number, number, number][] = [];
		const s = SYM[t];
		if (s) {
			const q = rng(hash(t + (i % this.L.w) + '_' + Math.floor(i / this.L.w)));
			for (let n = 0; n < 260; n++) {
				const dx = (q() - 0.5) * HW * s[1];
				const dy = (q() - 0.5) * 2 * R * s[1];
				if (Math.abs(dy) / R + (Math.abs(dx) / (HW / 2)) * 0.5 > s[1]) continue;
				const x = this.L.x[i] + dx;
				const y = this.L.y[i] + dy;
				if (out.some((p) => (p[0] - x) ** 2 + ((p[1] - y) * 1.12) ** 2 < s[0] ** 2)) continue;
				out.push([x, y, Math.floor(q() * 1e9)]);
			}
		}
		this.spots.set(key, out);
		return out;
	}
	private symbols(i: number): [number, number, number][] {
		const t = this.map.terrain[i];
		const s = SYM[t];
		if (!s) return [];
		const others = this.L.near[i].filter((n) => n < i && this.map.terrain[n] === t).flatMap((n) => this.local(n));
		return this.local(i).filter(
			(p) => !others.some((o) => (o[0] - p[0]) ** 2 + ((o[1] - p[1]) * 1.12) ** 2 < s[0] ** 2)
		);
	}
	/** Paints a rectangle of the world. The context is already moved and scaled. */
	paint(g: Ctx, x0: number, y0: number, w: number, h: number) {
		const { L, map, T } = this;
		const wide = L.inside(x0 - 130, y0 - 130, x0 + w + 130, y0 + h + 130);
		g.fillStyle = this.paper ?? T.paper;
		g.fillRect(x0, y0, w, h);
		if (!wide.length) return;
		g.imageSmoothingEnabled = true;
		g.imageSmoothingQuality = 'high';
		const part = (src: HTMLCanvasElement, alpha: number) => {
			g.globalAlpha = alpha;
			g.drawImage(src, 0, 0, L.width, L.height);
			g.globalAlpha = 1;
		};
		const isW = (i: number) => isWater(map.terrain[i]);
		const landHexes = wide.filter((i) => !isW(i));
		const lp = L.path(landHexes);
		part(this.water, T.par ? 0.16 : 0.95);
		if (landHexes.length) {
			g.save();
			g.clip(lp);
			g.fillStyle = T.land;
			g.fillRect(x0, y0, w, h);
			part(this.land, T.par ? 0.22 : 0.95);
			g.restore();
		}
		const shore = L.border(wide, isW);
		if (landHexes.length && landHexes.length < wide.length) {
			const scale = Math.max(0.5, g.getTransform().a);
			const [c, x] = sheet(w, h, scale);
			x.translate(-x0, -y0);
			[34, 26, 19, 12.5, 6.5].forEach((d, i) => {
				x.globalCompositeOperation = 'source-over';
				x.strokeStyle = T.ink;
				x.globalAlpha = 0.32 + i * 0.13;
				x.lineWidth = 2 * d;
				x.stroke(shore);
				x.globalAlpha = 1;
				x.globalCompositeOperation = 'destination-out';
				x.lineWidth = 2 * d - 2;
				x.stroke(shore);
			});
			x.globalCompositeOperation = 'destination-out';
			x.fill(lp);
			g.drawImage(c, x0, y0, w, h);
		}
		g.strokeStyle = T.ink;
		g.lineWidth = 2.3;
		g.stroke(shore);
		if (this.grid) {
			const p = new Path2D();
			for (const i of wide)
				for (let e = 0; e < 6; e++) {
					const o = L.across(i, e);
					if (o >= 0 && o < i) continue;
					p.moveTo(...L.corner(i, e));
					p.lineTo(...L.corner(i, (e + 1) % 6));
				}
			g.save();
			g.setLineDash([1.5, 4.5]);
			g.lineWidth = 1;
			g.strokeStyle = T.soft;
			g.stroke(p);
			g.restore();
		}
		for (const i of wide) {
			if (map.terrain[i] !== 'coast') continue;
			const q = rng(i + 91);
			g.fillStyle = T.soft;
			for (let k = 0; k < 14; k++) {
				g.beginPath();
				g.arc(L.x[i] + (q() - 0.5) * 56, L.y[i] + (q() - 0.5) * 56, 0.8, 0, Math.PI * 2);
				g.fill();
			}
		}
		const near = new Set(wide);
		const joined = new Set<number>();
		for (const x of this.deep) {
			if (!x.hexes.some((h) => near.has(h))) continue;
			drawGorge(g, T, x);
			x.hexes.forEach((h) => joined.add(h));
		}
		this.rivers(g, near);
		const items: [number, () => void][] = [];
		for (const i of wide) {
			const t = map.terrain[i];
			const at = { x: L.x[i], y: L.y[i], r: Math.floor(i / L.w) };
			const q = () => rng(i * 31 + 7);
			if (t === 'volcano') items.push([at.y + 22, () => INK.volcano(g, q(), T, at)]);
			if (t === 'canyon' && !joined.has(i))
				items.push([at.y - 20, () => INK.rift(g, q(), T, at, 11, T.par ? T.paper : '#c98d62', 14)]);
			if (t === 'chasm' && !joined.has(i))
				items.push([at.y - 20, () => INK.rift(g, q(), T, at, 13, T.par ? '#3b2716' : '#2a2530', 7)]);
			const s = SYM[t];
			if (!s) continue;
			for (const [x, y, seed] of this.symbols(i)) {
				const below = L.at(x, y + 15);
				const front = below < 0 || map.terrain[below] !== t;
				items.push([y, () => s[2](g, rng(seed), T, x, y, front)]);
			}
		}
		items.sort((a, b) => a[0] - b[0]).forEach((x) => x[1]());
	}
	private rivers(g: Ctx, wide: Set<number>) {
		const { L, T, map } = this;
		for (const r of Object.values(map.rivers)) {
			if (!r.hexes.some((h) => wide.has(h))) continue;
			const q = rng(hash(r.id));
			const way = course(map, r.hexes);
			const p = way.map((h, i): [number, number] => {
				const end = i === 0 || i === way.length - 1;
				return [L.x[h] + (end ? 0 : (q() - 0.5) * 26), L.y[h] + (end ? 0 : (q() - 0.5) * 22)];
			});
			const line = new Path2D();
			line.moveTo(...p[0]);
			for (let i = 1; i < p.length; i++) {
				const a = p[i - 1];
				const b = p[i];
				const mx = (a[0] + b[0]) / 2;
				const my = (a[1] + b[1]) / 2;
				if (i === 1) line.lineTo(mx, my);
				else line.quadraticCurveTo(...a, mx, my);
			}
			line.lineTo(...p[p.length - 1]);
			// A river ends at the shore, not in the open sea.
			g.save();
			const dry = r.hexes.filter((h) => !isWater(map.terrain[h]));
			if (dry.length) g.clip(L.path(dry));
			g.strokeStyle = T.ink;
			g.lineWidth = 7;
			g.stroke(line);
			g.strokeStyle = T.par ? T.paper : '#a9cbdc';
			g.lineWidth = 4.4;
			g.stroke(line);
			g.restore();
		}
	}
	/** Draws the visible part. Returns true while pieces are still missing. */
	draw(g: Ctx, view: Rect, budget: number): boolean {
		return this.chunks.draw(g, view, budget);
	}
	/** Only the colours, until the piece is painted. */
	private rough(g: Ctx, x: number, y: number, size: number) {
		g.save();
		g.beginPath();
		g.rect(x, y, size, size);
		g.clip();
		g.fillStyle = this.T.paper;
		g.fillRect(x, y, size, size);
		g.globalAlpha = this.T.par ? 0.2 : 0.95;
		g.drawImage(this.water, 0, 0, this.L.width, this.L.height);
		g.restore();
	}
}
