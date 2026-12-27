import { neighbours, step } from '#lib/engine/hex.ts';
import { hash, HW, R, rng, TAU } from './ink.ts';

export type Point = [number, number];

/** Where hexes lie on the drawing, and the shared, slightly irregular edges between them. */
export class Layout {
	readonly w: number;
	readonly h: number;
	readonly n: number;
	readonly width: number;
	readonly height: number;
	readonly x: Float64Array;
	readonly y: Float64Array;
	readonly near: number[][];
	private vc = new Map<string, Point>();
	private ec = new Map<string, Point[]>();

	constructor(w: number, h: number, pad = 60) {
		this.w = w;
		this.h = h;
		this.n = w * h;
		this.width = w * HW + HW / 2 + pad * 2;
		this.height = (h - 1) * R * 1.5 + 2 * R + pad * 2;
		this.x = new Float64Array(this.n);
		this.y = new Float64Array(this.n);
		this.near = [];
		for (let i = 0; i < this.n; i++) {
			const c = i % w;
			const r = Math.floor(i / w);
			this.x[i] = pad + HW / 2 + c * HW + (r & 1 ? HW / 2 : 0);
			this.y[i] = pad + R + r * R * 1.5;
			this.near.push(neighbours(this, i));
		}
	}
	/** Corner i, clockwise from the top. */
	corner(h: number, i: number, r = R): Point {
		const a = (TAU / 6) * i - TAU / 4;
		return [this.x[h] + r * Math.cos(a), this.y[h] + r * Math.sin(a)];
	}
	private rough(h: number, i: number): Point {
		const [x, y] = this.corner(h, i);
		const k = Math.round(x) + '_' + Math.round(y);
		let p = this.vc.get(k);
		if (!p) {
			const q = rng(hash(k));
			this.vc.set(k, (p = [x + (q() - 0.5) * 13, y + (q() - 0.5) * 13]));
		}
		return p;
	}
	/** Edge from corner i to i + 1. Both neighbours get exactly the same line. */
	edge(h: number, i: number): Point[] {
		const a = this.rough(h, i);
		const b = this.rough(h, (i + 1) % 6);
		const ka = a.map(Math.round).join();
		const kb = b.map(Math.round).join();
		const forward = ka < kb;
		const k = forward ? ka + '|' + kb : kb + '|' + ka;
		let p = this.ec.get(k);
		if (!p) {
			const q = rng(hash(k));
			p = forward ? [a, b] : [b, a];
			for (let d = 0, s = 0.3; d < 3; d++, s *= 0.95) p = split(p, q, s);
			this.ec.set(k, p);
		}
		return forward ? p : [...p].reverse();
	}
	/** Neighbour across edge i (0 = upper right, clockwise), or -1. */
	across(h: number, i: number): number {
		return step(this, h, [1, 0, 5, 4, 3, 2][i]);
	}
	path(hexes: Iterable<number>, into = new Path2D()): Path2D {
		for (const h of hexes) {
			for (let i = 0; i < 6; i++) this.edge(h, i).forEach((q, j) => (i || j ? into.lineTo(...q) : into.moveTo(...q)));
			into.closePath();
		}
		return into;
	}
	/** The line around a group of hexes as closed loops. It covers the same land as `path` with far fewer points. */
	outline(hexes: Iterable<number>): Path2D {
		const all = new Set(hexes);
		const from = new Map<Point, Point[]>();
		for (const h of all)
			for (let i = 0; i < 6; i++) {
				const o = this.across(h, i);
				if (o >= 0 && all.has(o)) continue;
				const e = this.edge(h, i);
				from.set(e[0], e);
			}
		const p = new Path2D();
		// Three hexes meet in a corner, so exactly one edge leads on from the end of another.
		for (const [start] of from) {
			p.moveTo(...start);
			for (let at = start, e = from.get(at); e; e = from.get(at)) {
				from.delete(at);
				for (let j = 1; j < e.length; j++) p.lineTo(...e[j]);
				at = e[e.length - 1];
			}
			p.closePath();
		}
		return p;
	}
	plain(hexes: Iterable<number>, r = R): Path2D {
		const p = new Path2D();
		for (const h of hexes) {
			for (let i = 0; i < 6; i++) p[i ? 'lineTo' : 'moveTo'](...this.corner(h, i, r));
			p.closePath();
		}
		return p;
	}
	/** Lines between hexes that pass the test and neighbours that do not. */
	border(hexes: Iterable<number>, test: (i: number) => boolean, outside = false): Path2D {
		const p = new Path2D();
		for (const h of hexes) {
			if (!test(h)) continue;
			for (let i = 0; i < 6; i++) {
				const o = this.across(h, i);
				if (o < 0 ? outside : !test(o)) this.edge(h, i).forEach((q, j) => (j ? p.lineTo(...q) : p.moveTo(...q)));
			}
		}
		return p;
	}
	at(x: number, y: number): number {
		const r0 = Math.round((y - this.y[0]) / (R * 1.5));
		let best = -1;
		let far = R * R * 1.05;
		for (let r = r0 - 1; r <= r0 + 1; r++) {
			if (r < 0 || r >= this.h) continue;
			const c0 = Math.round((x - this.x[r * this.w]) / HW);
			for (let c = c0 - 1; c <= c0 + 1; c++) {
				if (c < 0 || c >= this.w) continue;
				const i = r * this.w + c;
				const d = (this.x[i] - x) ** 2 + (this.y[i] - y) ** 2;
				if (d < far) {
					far = d;
					best = i;
				}
			}
		}
		return best;
	}
	/** Hexes whose centre lies in a rectangle. */
	inside(x0: number, y0: number, x1: number, y1: number): number[] {
		const out: number[] = [];
		const r0 = Math.max(0, Math.ceil((y0 - this.y[0]) / (R * 1.5)));
		const r1 = Math.min(this.h - 1, Math.floor((y1 - this.y[0]) / (R * 1.5)));
		for (let r = r0; r <= r1; r++) {
			const at = this.x[r * this.w];
			const c0 = Math.max(0, Math.ceil((x0 - at) / HW));
			const c1 = Math.min(this.w - 1, Math.floor((x1 - at) / HW));
			for (let c = c0; c <= c1; c++) out.push(r * this.w + c);
		}
		return out;
	}
}

/** Halves every piece of a line and moves the middle sideways. */
export function split(p: Point[], q: () => number, s: number): Point[] {
	const n: Point[] = [p[0]];
	for (let j = 1; j < p.length; j++) {
		const u = p[j - 1];
		const v = p[j];
		const o = (q() - 0.5) * s * 2;
		n.push([(u[0] + v[0]) / 2 - (v[1] - u[1]) * o, (u[1] + v[1]) / 2 + (v[0] - u[0]) * o], v);
	}
	return n;
}
