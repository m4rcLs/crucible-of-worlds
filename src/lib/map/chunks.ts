import { type Ctx, sheet } from './ink.ts';

/** Time for new pieces per picture, in milliseconds, as long as others can stand in for them. */
const SHORT = 5;

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
	scale: number;
}
interface Chunk {
	/** Nothing where there is nothing to see. */
	canvas: HTMLCanvasElement | null;
	stale: boolean;
	used: number;
}
interface Options {
	/** Paints a square of the world. The context is already moved and scaled. */
	paint(g: Ctx, x: number, y: number, size: number): void;
	/** Shows something simple until a piece is painted. */
	rough?(g: Ctx, x: number, y: number, size: number): void;
	/** Whether there is anything to paint in this square. */
	any?(x: number, y: number, size: number): boolean;
	/** Pieces that cover everything overlap a little, which hides the seams. */
	solid?: boolean;
	keep?: number;
	/** Side of a piece in pixels. Small ones spread long work over more pictures. */
	tile?: number;
}

/** Whatever does not move is painted once in square pieces and kept until something changes. */
export class Chunks {
	private all = new Map<string, Chunk>();
	private opt: Options;
	private tick = 0;
	private tile: number;
	constructor(opt: Options) {
		this.opt = opt;
		this.tile = opt.tile ?? 512;
	}
	clear() {
		this.all.clear();
	}
	/** Pieces close to these places are painted again. The old ones stay visible until then. */
	touch(places: [number, number][], reach: number) {
		for (const [key, c] of this.all) {
			const [size, cx, cy] = key.split('_').map(Number);
			c.stale ||= places.some(
				([x, y]) =>
					x > cx * size - reach && x < (cx + 1) * size + reach && y > cy * size - reach && y < (cy + 1) * size + reach
			);
		}
	}
	private make(old: Chunk | undefined, level: number, cx: number, cy: number): HTMLCanvasElement | null {
		const size = this.tile / level;
		if (this.opt.any && !this.opt.any(cx * size, cy * size, size)) return null;
		const canvas = old?.canvas ?? sheet(this.tile, this.tile, 1)[0];
		const g = canvas.getContext('2d')!;
		g.setTransform(level, 0, 0, level, -cx * this.tile, -cy * this.tile);
		g.lineCap = g.lineJoin = 'round';
		if (!this.opt.solid) g.clearRect(cx * size, cy * size, size, size);
		this.opt.paint(g, cx * size, cy * size, size);
		return canvas;
	}
	/** The same square from pieces of another resolution, if they are there. */
	private other(size: number, cx: number, cy: number): ((g: Ctx, side: number) => void) | undefined {
		const get = (s: number, x: number, y: number) => {
			const c = this.all.get(`${s}_${x}_${y}`);
			if (c) c.used = this.tick;
			return c;
		};
		const four = [0, 1, 2, 3].map((i) => get(size / 2, cx * 2 + (i & 1), cy * 2 + (i >> 1)));
		if (four.every((c) => c))
			return (g, side) =>
				four.forEach((c, i) => {
					const at = [(cx + (i & 1) / 2) * size, (cy + (i >> 1) / 2) * size] as const;
					if (c!.canvas) g.drawImage(c!.canvas, ...at, side - size / 2, side - size / 2);
				});
		for (let n = 2; n <= 8; n *= 2) {
			const c = get(size * n, Math.floor(cx / n), Math.floor(cy / n));
			if (!c) continue;
			const part = this.tile / n;
			const [x, y] = [(cx - Math.floor(cx / n) * n) * part, (cy - Math.floor(cy / n) * n) * part];
			return (g, side) => c.canvas && g.drawImage(c.canvas, x, y, part, part, cx * size, cy * size, side, side);
		}
	}
	/** Draws the visible part. Returns true while pieces are still missing. */
	draw(g: Ctx, view: Rect, budget: number): boolean {
		this.tick++;
		// Painted at the next higher resolution, so that pieces can be reused while zooming.
		const level = Math.min(2, Math.max(0.25, 2 ** Math.ceil(Math.log2(view.scale) - 0.2)));
		const size = this.tile / level;
		const side = size + (this.opt.solid ? 0.6 / view.scale : 0);
		const t0 = performance.now();
		let missing = false;
		for (let cy = Math.floor(view.y / size); cy * size < view.y + view.h; cy++) {
			for (let cx = Math.floor(view.x / size); cx * size < view.x + view.w; cx++) {
				const key = `${size}_${cx}_${cy}`;
				let c = this.all.get(key);
				if (!c || c.stale) {
					// With something to show in the meantime, new pieces may take a few pictures longer.
					const other = c ? undefined : this.other(size, cx, cy);
					if (performance.now() - t0 < (c || other ? Math.min(budget, SHORT) : budget)) {
						c = { canvas: this.make(c, level, cx, cy), stale: false, used: this.tick };
						this.all.set(key, c);
					} else {
						missing = true;
						if (!c) {
							if (other) other(g, side);
							else this.opt.rough?.(g, cx * size, cy * size, size);
							continue;
						}
					}
				}
				c.used = this.tick;
				if (c.canvas) g.drawImage(c.canvas, cx * size, cy * size, side, side);
			}
		}
		const keep = this.opt.keep ?? 90;
		if (this.all.size > keep) {
			const old = [...this.all.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, this.all.size - keep);
			for (const [k, c] of old) if (c.used !== this.tick) this.all.delete(k);
		}
		return missing;
	}
}

const stamps = new Map<string, HTMLCanvasElement>();
/**
 * A small drawing that is needed very often, as a picture. Stamping it is far cheaper than drawing it each time.
 * It covers `r` units around its middle and is sharp enough for the given scale.
 * Between one size and the next, the scale grows by the power of two of `step`.
 */
export function stamp(name: string, r: number, scale: number, draw: (g: Ctx) => void, step = 1): HTMLCanvasElement {
	const level = Math.min(6, Math.max(0.25, 2 ** (Math.ceil(Math.log2(scale) / step - 0.1) * step)));
	const key = `${name}_${level}`;
	let c = stamps.get(key);
	if (!c) {
		if (stamps.size > 600) stamps.clear();
		const [k, g] = sheet(r * 2, r * 2, level);
		g.translate(r, r);
		draw(g);
		stamps.set(key, (c = k));
	}
	return c;
}
