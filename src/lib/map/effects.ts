import type { Climate, Terrain } from '#lib/engine/catalog.ts';
import type { WorldMap } from '#lib/engine/types.ts';
import { Chunks, type Rect, stamp } from './chunks.ts';
import { type Ctx, hash, INK, R, rng, sheet, TAU, type Theme } from './ink.ts';
import { type Layout, type Point, split } from './layout.ts';
import { bank, type Cover, coverOf, lying } from './lying.ts';

const mod = (a: number, n: number) => ((a % n) + n) % n;

function blob(c: string, r = 64): HTMLCanvasElement {
	const [k, x] = sheet(r * 2, r * 2, 1);
	const a = x.createRadialGradient(r, r, 0, r, r, r);
	a.addColorStop(0, `rgba(${c},.9)`);
	a.addColorStop(0.5, `rgba(${c},.42)`);
	a.addColorStop(1, `rgba(${c},0)`);
	x.fillStyle = a;
	x.fillRect(0, 0, 2 * r, 2 * r);
	return k;
}
let blobs: Record<string, HTMLCanvasElement> | undefined;
const B = () =>
	(blobs ??= {
		fog: blob('255,255,255'),
		dark: blob('52,58,82'),
		smoke: blob('70,60,60'),
		violet: blob('58,16,84'),
		gold: blob('255,214,96'),
		fire: blob('255,120,30'),
		dust: blob('200,130,60')
	});

export type View = Rect;

function star(g: Ctx, x: number, y: number, r: number, fill: string, line?: string) {
	g.beginPath();
	for (let i = 0; i < 8; i++) {
		const a = (i * TAU) / 8 - TAU / 4;
		const q = i % 2 ? r * 0.28 : r;
		g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q);
	}
	g.closePath();
	g.fillStyle = fill;
	g.fill();
	if (line) {
		g.lineWidth = 0.6;
		g.strokeStyle = line;
		g.stroke();
	}
}

/** A star as a stamp, 5 units large. */
const spark = (name: string, scale: number, fill: string, line: string) =>
	stamp(name, 6, scale, (g) => star(g, 0, 0, 5, fill, line));
const put = (g: Ctx, c: HTMLCanvasElement, x: number, y: number, half: number) =>
	g.drawImage(c, x - half, y - half, half * 2, half * 2);

export function wave(g: Ctx, x: number, y: number, s: number, alpha: number, ink: string) {
	g.globalAlpha = alpha;
	g.beginPath();
	g.moveTo(x - 8 * s, y);
	g.quadraticCurveTo(x - 4 * s, y - 4.5 * s, x, y);
	g.quadraticCurveTo(x + 4 * s, y + 4.5 * s, x + 8 * s, y);
	g.strokeStyle = ink;
	g.lineWidth = 1.1;
	g.stroke();
	g.globalAlpha = 1;
}

/** Three wavy lines of hot air: thick and light below, thin and dark above. */
function tremble(g: Ctx, phase: number) {
	g.beginPath();
	for (let d = 0; d < 3; d++)
		for (let i = 0; i <= 12; i++)
			g[i ? 'lineTo' : 'moveTo']((d - 1) * 9 + Math.sin(i * 0.8 + phase + d) * 3, 17 - i * 2.6 - (d === 1 ? 4 : 0));
	g.lineWidth = 4.2;
	g.strokeStyle = 'rgba(255,240,196,.8)';
	g.stroke();
	g.lineWidth = 1.6;
	g.strokeStyle = 'rgba(196,66,12,.95)';
	g.stroke();
}

/** Side of the square in which particles repeat, in world units. */
const F = 420;
const COUNT: Record<Climate, number> = {
	temperate: 0,
	snow: 110,
	rain: 80,
	storm: 95,
	fog: 12,
	frost: 26,
	drought: 34,
	heat: 26
};

/** Weather over the climate zones. Every kind of climate is drawn once and cut out with a soft mask. */
export class Weather {
	private L: Layout;
	private zones: {
		kind: Climate;
		hexes: Set<number>;
		mask: HTMLCanvasElement;
		canvas: HTMLCanvasElement;
		g: Ctx;
		x0: number;
		y0: number;
		x1: number;
		y1: number;
	}[] = [];
	private climate: Climate[] = [];
	private covers: Cover[] = [];
	private stills = new Map<Climate, Chunks>();
	private parts = new Map<Climate, [number, number, number, number][]>();
	private bolt: { p: Point[]; at: number } | null = null;
	private next = 2;
	constructor(L: Layout) {
		this.L = L;
	}
	setMap(climate: Climate[], terrain: Terrain[]) {
		const covers = terrain.map(coverOf);
		const hit = climate.flatMap((c, i): Point[] =>
			c === this.climate[i] && (c === 'temperate' || covers[i] === this.covers[i]) ? [] : [[this.L.x[i], this.L.y[i]]]
		);
		const same = climate === this.climate;
		this.climate = climate;
		this.covers = covers;
		if (hit.length) for (const c of this.stills.values()) c.touch(hit, 2 * R);
		if (same) return;
		const by = new Map<Climate, Set<number>>();
		climate.forEach((c, i) => c !== 'temperate' && (by.get(c) ?? by.set(c, new Set()).get(c)!).add(i));
		this.zones = [...by].map(([kind, hexes]) => {
			const s = 0.11;
			const [mask, x] = sheet(this.L.width, this.L.height, s);
			x.fill(this.L.outline(hexes));
			let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
			for (const h of hexes) {
				x0 = Math.min(x0, this.L.x[h] - R - 12);
				x1 = Math.max(x1, this.L.x[h] + R + 12);
				y0 = Math.min(y0, this.L.y[h] - R - 12);
				y1 = Math.max(y1, this.L.y[h] + R + 12);
			}
			const [canvas, g] = sheet(1, 1, 1);
			return { kind, hexes, mask, canvas, g, x0, y0, x1, y1 };
		});
	}
	private particles(k: Climate) {
		let p = this.parts.get(k);
		if (!p) {
			const q = rng(hash(k));
			p = Array.from({ length: COUNT[k] }, () => [q() * F, q() * F, q(), q()]);
			this.parts.set(k, p);
		}
		return p;
	}
	/** What lies on the ground. Painted once, and again only where something changes. */
	private ground(kind: Climate): Chunks {
		const known = this.stills.get(kind);
		if (known) return known;
		const { L } = this;
		const near = (x: number, y: number, size: number) =>
			L.inside(x - R, y - R, x + size + R, y + size + R).filter((h) => this.climate[h] === kind);
		const c = new Chunks({
			any: (x, y, size) => near(x, y, size).length > 0,
			paint: (g, x, y, size) => {
				for (const h of near(x, y, size)) lying(g, L, h, kind, this.covers[h]);
			},
			keep: 40
		});
		this.stills.set(kind, c);
		return c;
	}
	/**
	 * `density` from 0 to 1 thins out the particles on slow devices and when zoomed out.
	 * Returns true while something is still missing.
	 */
	draw(out: Ctx, v: View, t: number, density: number, dpr: number, budget: number): boolean {
		let missing = false;
		const res = Math.min(v.scale, 1.25 * dpr);
		for (const z of this.zones) {
			const x0 = Math.max(v.x, z.x0);
			const y0 = Math.max(v.y, z.y0);
			const x1 = Math.min(v.x + v.w, z.x1);
			const y1 = Math.min(v.y + v.h, z.y1);
			if (x1 - x0 < 2 || y1 - y0 < 2) continue;
			const w = Math.ceil((x1 - x0) * res);
			const h = Math.ceil((y1 - y0) * res);
			const { g, canvas } = z;
			if (canvas.width < w || canvas.height < h) {
				canvas.width = Math.max(canvas.width, w);
				canvas.height = Math.max(canvas.height, h);
			}
			g.setTransform(1, 0, 0, 1, 0, 0);
			g.globalCompositeOperation = 'source-over';
			g.globalAlpha = 1;
			g.clearRect(0, 0, w, h);
			g.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
			g.lineCap = g.lineJoin = 'round';
			g.save();
			g.beginPath();
			g.rect(x0, y0, x1 - x0, y1 - y0);
			g.clip();
			this.kind(g, z.kind, z.hexes, x0, y0, x1, y1, t, density, () => {
				const view = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, scale: res };
				if (z.kind !== 'fog' && this.ground(z.kind).draw(g, view, budget)) missing = true;
			});
			g.globalAlpha = 1;
			g.globalCompositeOperation = 'destination-in';
			g.imageSmoothingQuality = 'high';
			g.drawImage(z.mask, 0, 0, this.L.width, this.L.height);
			g.restore();
			out.drawImage(canvas, 0, 0, w, h, x0, y0, w / res, h / res);
		}
		return missing;
	}
	private kind(
		g: Ctx,
		k: Climate,
		hexes: Set<number>,
		x0: number,
		y0: number,
		x1: number,
		y1: number,
		t: number,
		density: number,
		ground: () => void
	) {
		const tint = (c: string, a: number) => {
			g.globalAlpha = a;
			g.fillStyle = c;
			g.fillRect(x0, y0, x1 - x0, y1 - y0);
			g.globalAlpha = 1;
		};
		const all = this.particles(k);
		const p = all.slice(0, Math.max(3, Math.round(all.length * density)));
		const thick = density < 0.5 ? 1.6 : 1;
		const each = (fn: (ox: number, oy: number, n: number) => void) => {
			for (let a = Math.floor(x0 / F); a * F < x1; a++)
				for (let b = Math.floor(y0 / F); b * F < y1; b++) fn(a * F, b * F, a * 7 + b * 13);
		};
		if (k === 'snow') {
			tint('#eef5fa', 0.5);
			ground();
			g.fillStyle = '#fff';
			g.strokeStyle = 'rgba(90,125,155,.75)';
			g.lineWidth = 0.5;
			g.beginPath();
			each((ox, oy) => {
				for (const [x, y, a, b] of p) {
					const r = (0.9 + a * 2) * thick;
					const u = ox + mod(x + Math.sin(t * 0.45 + b * 9) * 8 + t * 3, F);
					const v = oy + mod(y + t * (7 + a * 9), F);
					g.moveTo(u + r, v);
					g.arc(u, v, r, 0, TAU);
				}
			});
			g.fill();
			g.stroke();
		}
		if (k === 'rain' || k === 'storm') {
			const st = k === 'storm';
			tint(st ? '#2d3450' : '#41607f', st ? 0.3 : 0.2);
			ground();
			g.globalAlpha = st ? 0.5 : 0.3;
			each((ox, oy) => {
				for (let i = 0; i < (st ? 5 : 3); i++) {
					const s = 150 + ((i * 37) % 70);
					for (const wrap of [0, -F])
						g.drawImage(
							B().dark,
							ox + mod(i * 97 + t * (st ? 9 : 4), F) + wrap,
							oy + mod(i * 131, F - 60) - 20,
							s,
							s * 0.62
						);
				}
			});
			g.globalAlpha = 1;
			const v = st ? 190 : 105;
			const sl = st ? 0.42 : 0.26;
			const l = (st ? 15 : 11) * thick;
			g.beginPath();
			each((ox, oy) => {
				for (const [x, y, a] of p) {
					const yy = mod(y + t * v * (0.8 + a * 0.4), F);
					const xx = mod(x - yy * sl, F);
					g.moveTo(ox + xx, oy + yy);
					g.lineTo(ox + xx - l * sl, oy + yy + l);
				}
			});
			g.lineWidth = 1.2 * thick;
			g.strokeStyle = st ? 'rgba(225,235,255,.85)' : 'rgba(35,75,125,.75)';
			g.stroke();
			if (!st && density > 0.4) {
				g.beginPath();
				each((ox, oy) => {
					for (const [x, y, a] of p.slice(0, 34)) {
						const f = mod(t * 0.7 + a * 7, 1);
						g.moveTo(ox + x + f * 6, oy + y);
						g.ellipse(ox + x, oy + y, f * 6, f * 2.4, 0, 0, TAU);
					}
				});
				g.strokeStyle = 'rgba(35,75,125,.35)';
				g.lineWidth = 0.9;
				g.stroke();
			}
			if (st) this.lightning(g, hexes, t, tint);
		}
		/** Hexes of this kind in sight. From afar, only some of them. */
		const each1 = (step: number, fn: (h: number, x: number, y: number, c: Cover, q: () => number) => void) => {
			for (const h of this.L.inside(x0 - R, y0 - R, x1 + R, y1 + R))
				if (hexes.has(h) && (Math.imul(h, 2654435761) >>> 8) % step === 0)
					fn(h, this.L.x[h], this.L.y[h], this.covers[h], rng(h * 41 + 9));
		};
		if (k === 'fog') {
			tint('#e4eaef', 0.5);
			each((ox, oy, n) => {
				p.forEach(([x, y, a, b], i) => {
					const s = 120 + a * 100;
					g.globalAlpha = 0.5 + 0.18 * Math.sin(t * 0.4 + b * 9 + n);
					const u = mod(x + t * (5 + a * 8) * (i % 2 ? 1 : -0.7), F);
					for (const wrap of [0, -F])
						g.drawImage(B().fog, ox + u + wrap, oy + y - s * 0.3 + Math.sin(t * 0.3 + a * 8) * 6, s, s * 0.5);
				});
			});
			// Banks with an outline can be seen on snow and salt as well. Between peaks they lie low.
			const far = density < 0.6;
			const scale = g.getTransform().a;
			const long = stamp('bank-long', 34, scale, (x) => bank(x, true));
			const round = stamp('bank-round', 34, scale, (x) => bank(x, false));
			each1(density < 0.2 ? 3 : far ? 2 : 1, (_, x, y, c, q) => {
				const list = far ? [0] : c === 'high' ? [16, 26] : [-17, 15];
				for (const down of list) {
					const [a, b, s] = [q(), q(), (far ? 1.3 : 0.62) + q() * 0.3];
					g.globalAlpha = 0.82 + 0.16 * Math.sin(t * 0.5 + a * 9);
					const u = x + (a - 0.5) * 38 + Math.sin(t * (0.12 + b * 0.1) + b * 20) * 13;
					put(g, c === 'water' || c === 'air' || b > 0.6 ? long : round, u, y + down + (b - 0.5) * 12, 34 * s);
				}
			});
			g.globalAlpha = 1;
		}
		if (k === 'heat') {
			tint('#f08a24', 0.25 + 0.04 * Math.sin(t * 1.3));
			ground();
			// Air that trembles, as a few ready pictures. Drawing every line anew would take far too long.
			const scale = g.getTransform().a;
			const step = Math.floor(t * 8);
			const side = 24 * (thick > 1 ? 1.3 : 1);
			each((ox, oy) => {
				for (const [x, y, a, b] of p) {
					const f = mod(t * 0.16 + a, 1);
					const n = mod(step + Math.floor(b * 8), 8);
					g.globalAlpha = Math.sin(f * Math.PI);
					put(
						g,
						stamp(`tremble${n}`, 24, scale, (k) => tremble(k, (n / 8) * TAU)),
						ox + x,
						oy + y - f * 26,
						side
					);
				}
			});
			// Water steams, and woods smoulder.
			if (density > 0.3)
				each1(density < 0.6 ? 2 : 1, (_, x, y, c, q) => {
					if (c !== 'water' && c !== 'wood') return;
					for (let i = 0; i < (c === 'water' ? 3 : 5) * density; i++) {
						const [u, v, a] = [x + (q() - 0.5) * 56, y + (q() - 0.5) * 50, q()];
						const f = mod(t * (0.13 + a * 0.08) + a * 7, 1);
						const up = v - f * 34;
						if (c === 'water') {
							const s = 13 + f * 26;
							g.globalAlpha = Math.sin(f * Math.PI) * 0.95;
							g.drawImage(B().fog, u - s / 2 + Math.sin(f * 6 + a * 9) * 4, up - s / 2, s, s);
						} else {
							g.globalAlpha = Math.sin(f * Math.PI);
							g.drawImage(B().fire, u - 7, up - 7, 14, 14);
							g.fillStyle = '#fff2b0';
							g.fillRect(u - 1.1, up - 1.1, 2.2, 2.2);
						}
					}
				});
			g.globalAlpha = 1;
		}
		if (k === 'drought') {
			tint('#c8752a', 0.3);
			ground();
			each((ox, oy) => {
				for (const [x, y, a, b] of p) {
					const s = 22 + a * 30;
					const u = ox + mod(x + t * (20 + a * 26), F);
					g.globalAlpha = 0.25;
					g.drawImage(B().dust, u - s, oy + y + Math.sin(t + b * 9) * 5, s * 1.7, s * 0.5);
					g.globalAlpha = 0.7;
					g.fillStyle = '#8a4f1e';
					g.fillRect(u, oy + y + Math.sin(t * 2 + b * 9) * 6, 1.6, 1.6);
				}
			});
			g.globalAlpha = 1;
		}
		if (k === 'frost') {
			tint('#bfe2f5', 0.45);
			ground();
			const twinkle = spark('frost', g.getTransform().a, '#fff', 'rgba(70,125,165,.8)');
			each((ox, oy, n) => {
				for (const [x, y, a] of p) {
					const f = Math.max(0, Math.sin(t * 1.4 + a * 20 + n)) ** 6;
					if (f > 0.02) put(g, twinkle, ox + x, oy + y, 6 * f);
				}
			});
		}
	}
	/** One soft flash every few seconds at most, never flickering. */
	private lightning(g: Ctx, hexes: Set<number>, t: number, tint: (c: string, a: number) => void) {
		if (t > this.next) {
			const q = rng(Math.floor(t * 10));
			const all = [...hexes];
			const h = all[Math.floor(q() * all.length)];
			let x = this.L.x[h] + 8;
			let y = this.L.y[h] - 40;
			const p: Point[] = [[x, y]];
			while (y < this.L.y[h] + 24) {
				x += (q() - 0.55) * 17;
				y += 5 + q() * 8;
				p.push([x, y]);
			}
			this.bolt = { p, at: t };
			this.next = t + 3.8 + q() * 3;
		}
		const b = this.bolt;
		if (!b || t - b.at > 0.55 || t < b.at) return;
		const f = 1 - (t - b.at) / 0.55;
		tint('#e9efff', 0.22 * f);
		g.globalAlpha = f;
		g.beginPath();
		b.p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q));
		const mid = b.p[Math.floor(b.p.length / 2)];
		g.moveTo(...mid);
		g.lineTo(mid[0] + 9, mid[1] + 10);
		g.lineTo(mid[0] + 8, mid[1] + 17);
		g.lineWidth = 5;
		g.strokeStyle = 'rgba(255,226,122,.55)';
		g.stroke();
		g.lineWidth = 2;
		g.strokeStyle = '#fffbe6';
		g.stroke();
		g.globalAlpha = 1;
	}
}

interface Vein {
	p: Point[];
	r0: number;
	r1: number;
	/** Direction across the line at every point. */
	across: Point[];
	ph: number;
	main: boolean;
}
/** From this scale on, veins throb. Further away nobody could see it. */
const THROB = 0.65;

/** Corrupted and purified land in three visible levels each. */
export class Aura {
	private L: Layout;
	private map!: WorldMap;
	private dark!: HTMLCanvasElement;
	private light!: HTMLCanvasElement;
	private veins = new Map<number, Vein[]>();
	private any = false;
	/** All veins from afar, only the small ones close by, and the glow around the large ones. */
	private far = this.pieces((g, o) => this.vein(g, o, null, 0, 2), '#2b0e40');
	private small = this.pieces((g, o) => !o.main && this.vein(g, o, null, 0), '#2b0e40');
	private glow = this.pieces((g, o) => o.main && this.vein(g, o, null, 3.2), '#7e34aa');
	constructor(L: Layout) {
		this.L = L;
	}
	private pieces(draw: (g: Ctx, o: Vein) => void, color: string): Chunks {
		// Veins reach into the next hex.
		const near = (x: number, y: number, size: number) =>
			this.L.inside(x - 2 * R, y - 2 * R, x + size + 2 * R, y + size + 2 * R).filter((i) => this.map.align[i] < 0);
		return new Chunks({
			any: (x, y, size) => near(x, y, size).length > 0,
			paint: (g, x, y, size) => {
				const out = ([u, v]: Point) => u < x - 24 || v < y - 24 || u > x + size + 24 || v > y + size + 24;
				g.fillStyle = color;
				// Many small shapes are filled much faster than a huge one.
				for (const i of near(x, y, size)) {
					g.beginPath();
					for (const o of this.grow(i)) if (!out(o.p[0]) || !out(o.p[o.p.length - 1])) draw(g, o);
					g.fill();
				}
			},
			keep: 160,
			tile: 256
		});
	}
	private level(i: number) {
		return Math.max(-3, Math.min(3, this.map.align[i]));
	}
	setMap(map: WorldMap) {
		const old = this.map;
		this.map = map;
		this.veins.clear();
		const hit = map.align.flatMap((a, i): Point[] => (a === old?.align[i] ? [] : [[this.L.x[i], this.L.y[i]]]));
		// A change also shows in the veins of the neighbours.
		for (const c of [this.far, this.small, this.glow]) c.touch(hit, 4 * R);
		const tint = (sign: number, c: string, f: number) => {
			const [a, x] = sheet(this.L.width, this.L.height, 0.1);
			x.fillStyle = c;
			for (let i = 0; i < this.L.n; i++) {
				const v = this.level(i) * sign;
				if (v <= 0) continue;
				x.globalAlpha = f * v;
				x.fill(this.L.path([i]));
			}
			return a;
		};
		this.any = map.align.some((v) => v !== 0);
		this.dark = tint(-1, '#2f0f47', 0.115);
		this.light = tint(1, '#ffcf4d', 0.13);
	}
	private grow(i: number): Vein[] {
		const known = this.veins.get(i);
		if (known) return known;
		const { L } = this;
		const l = -this.level(i);
		const q = rng(i * 77 + 11);
		const out: Vein[] = [];
		const line = (a: Point, b: Point) => {
			let p = [a, b];
			for (let d = 0, s = 0.24; d < 4; d++, s *= 0.95) p = split(p, q, s);
			return p;
		};
		const add = (a: Point, b: Point, r0: number, r1: number, dep: number) => {
			const p = line(a, b);
			const across = p.map((_, i): Point => {
				const [u, v] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]];
				const d = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1;
				return [-(v[1] - u[1]) / d, (v[0] - u[0]) / d];
			});
			out.push({ p, r0, r1, across, ph: q() * 9, main: dep === 2 });
			if (dep > 0)
				for (let n = 0; n < dep + 1; n++) {
					const m = p[3 + Math.floor(q() * (p.length - 6))];
					const an = Math.atan2(b[1] - a[1], b[0] - a[0]) + (q() < 0.5 ? -1 : 1) * (0.6 + q() * 0.7);
					const len = (10 + q() * 13) * (dep / 2);
					add(m, [m[0] + Math.cos(an) * len, m[1] + Math.sin(an) * len], r0 * 0.5, 0.3, dep - 1);
				}
		};
		const c: Point = [L.x[i], L.y[i] + 2];
		L.near[i].forEach((o, n) => {
			const mid: Point = [(L.x[i] + L.x[o]) / 2, (L.y[i] + L.y[o]) / 2];
			const k = rng(hash(Math.round(mid[0]) + '_' + Math.round(mid[1])));
			mid[0] += (k() - 0.5) * 16;
			mid[1] += (k() - 0.5) * 16;
			const other = -this.level(o);
			if (other > 0) add(c, mid, l * 0.72, (l + other) * 0.32, l > 1 ? 2 : 1);
			else if (l === 3 || (n + i) % 2 === 0) {
				const e = l === 3 ? 1.25 : 0.75;
				add(c, [L.x[i] + (mid[0] - L.x[i]) * e, L.y[i] + (mid[1] - L.y[i]) * e], l * 0.62, 0.25, l > 1 ? 2 : 1);
			}
		});
		this.veins.set(i, out);
		return out;
	}
	/** The outline of a vein. Without a time it does not throb. From afar, every second point is enough. */
	private vein(g: Ctx, o: Vein, t: number | null, extra: number, step = 1) {
		const { p, across, r0, r1, ph } = o;
		const n = p.length;
		const at = (i: number, side: number, first: boolean) => {
			const r =
				(r0 + ((r1 - r0) * i) / (n - 1)) * (t === null ? 1 : 1 + 0.22 * Math.sin(t * 2.1 + ph - i * 0.45)) + extra;
			const x = p[i][0] + across[i][0] * r * side;
			const y = p[i][1] + across[i][1] * r * side;
			if (first) g.moveTo(x, y);
			else g.lineTo(x, y);
		};
		for (let i = 0; i < n; i += step) at(i, 1, !i);
		for (let i = n - 1; i >= 0; i -= step) at(i, -1, false);
		g.closePath();
	}
	/** Returns true while something is still missing. */
	draw(g: Ctx, v: View, t: number, density: number, budget: number): boolean {
		if (!this.any) return false;
		let missing = false;
		const seen = this.L.inside(v.x - R, v.y - R, v.x + v.w + R, v.y + v.h + R);
		const bad = seen.filter((i) => this.map.align[i] < 0);
		const good = seen.filter((i) => this.map.align[i] > 0);
		g.imageSmoothingQuality = 'high';
		if (bad.length) {
			g.drawImage(this.dark, 0, 0, this.L.width, this.L.height);
			const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
			const all = density >= 0.35;
			if (all) {
				g.globalAlpha = 0.16 + 0.12 * pulse;
				missing = this.glow.draw(g, v, budget);
				g.globalAlpha = 1;
			}
			const main = v.scale >= THROB || all ? bad.flatMap((i) => this.grow(i).filter((o) => o.main)) : [];
			if (v.scale >= THROB) {
				missing = this.small.draw(g, v, budget) || missing;
				g.beginPath();
				for (const o of main) this.vein(g, o, t, 0);
				g.fillStyle = '#2b0e40';
				g.fill();
			} else missing = this.far.draw(g, v, budget) || missing;
			if (all) {
				const dot = stamp('dot', 2, v.scale, (x) => {
					x.fillStyle = '#d58bff';
					x.beginPath();
					x.arc(0, 0, 1.7, 0, TAU);
					x.fill();
				});
				for (const o of main) {
					const n = o.p.length - 1;
					const f = mod(t * 0.28 + o.ph, 1);
					const i = Math.min(n - 1, Math.floor(f * n));
					const u = f * n - i;
					const [a, b] = [o.p[i], o.p[i + 1]];
					g.globalAlpha = Math.sin(f * Math.PI);
					put(g, dot, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 2);
				}
				for (const h of bad) {
					const q = rng(h * 5 + 1);
					for (let i = 0; i < -this.level(h) * 2 * density; i++) {
						const [x, y, a, b] = [this.L.x[h] + (q() - 0.5) * 50, this.L.y[h] + (q() - 0.5) * 46, q(), q()];
						const f = mod(t * 0.16 + a, 1);
						const s = 12 + f * 26;
						g.globalAlpha = Math.sin(f * Math.PI) * 0.4;
						g.drawImage(B().violet, x + Math.sin(t + b * 9) * 6 * f - s / 2, y - f * 32 - s / 2, s, s);
					}
				}
			}
			g.globalAlpha = 1;
		}
		if (good.length) {
			g.globalAlpha = 0.75 + 0.25 * Math.sin(t * 1.1);
			g.drawImage(this.light, 0, 0, this.L.width, this.L.height);
			g.globalAlpha = 1;
			const gold = spark('gold', v.scale, '#fffbe0', 'rgba(165,115,10,.85)');
			for (const h of good) {
				const q = rng(h * 9 + 2);
				const v = this.level(h);
				for (let i = 0; i < v * 6 * density; i++) {
					const [x, y, a, b] = [this.L.x[h] + (q() - 0.5) * 62, this.L.y[h] + (q() - 0.5) * 60, q(), q()];
					const f = mod(t * (0.1 + a * 0.09) + b, 1);
					const al = Math.sin(f * Math.PI);
					const px = x + Math.sin(t * 0.9 + a * 20) * 4;
					const py = y + 14 - f * 32;
					const s = 11 + v * 3;
					g.globalAlpha = al * 0.7;
					g.drawImage(B().gold, px - s / 2, py - s / 2, s, s);
					g.globalAlpha = al;
					put(g, gold, px, py, (2.6 + a * 3.4) * 1.2);
				}
			}
			g.globalAlpha = 1;
		}
		return missing;
	}
}

/** Waves, volcano smoke and floating islands. */
export class Life {
	private L: Layout;
	private T: Theme;
	private map!: WorldMap;
	private isles = new Map<number, HTMLCanvasElement>();
	/** Place, rhythm and size of the waves in every hex with water. */
	private waves: Record<number, [number, number, number, number][]> = {};
	constructor(L: Layout, T: Theme) {
		this.L = L;
		this.T = T;
	}
	setLook(T: Theme) {
		if (T !== this.T) this.isles.clear();
		this.T = T;
	}
	setMap(map: WorldMap) {
		this.map = map;
		this.waves = {};
		map.terrain.forEach((k, h) => {
			if (k !== 'sea' && k !== 'coast' && k !== 'lake' && k !== 'reef' && k !== 'floating') return;
			const q = rng(h * 3 + 1);
			const spread = k === 'lake' ? 16 : 54;
			this.waves[h] = Array.from({ length: k === 'sea' ? 3 : 1 }, () => [
				this.L.x[h] + (q() - 0.5) * spread,
				this.L.y[h] + (q() - 0.5) * spread,
				q() * 9,
				0.8 + q() * 0.5
			]);
		});
	}
	draw(g: Ctx, v: View, t: number, density: number) {
		const ink = this.T.ink;
		const drawn = stamp(`wave${ink}`, 10, v.scale, (x) => wave(x, 0, 0, 1, 1, ink));
		const seen = this.L.inside(v.x - R, v.y - R, v.x + v.w + R, v.y + v.h + 80);
		for (const h of seen) {
			const k = this.map.terrain[h];
			const x = this.L.x[h];
			const y = this.L.y[h];
			const waves = this.waves[h];
			if (waves && (density >= 0.3 || h % 3 === 0)) {
				for (let i = 0; i < (density > 0.5 ? waves.length : 1); i++) {
					const [a, b, p, s] = waves[i];
					g.globalAlpha = 0.35 + 0.3 * Math.sin(t * 0.7 + p + 1);
					put(g, drawn, a + Math.sin(t * 0.7 + p) * 4, b + Math.sin(t * 1.1 + p) * 1.3, 10 * s);
				}
				g.globalAlpha = 1;
			}
			if (k === 'volcano') {
				g.globalAlpha = (0.6 + 0.4 * Math.sin(t * 2.3)) * 0.8;
				g.drawImage(B().fire, x - 20, y - 32, 40, 30);
				for (let i = 0; i < 7; i++) {
					const f = mod(t * 0.14 + i / 7, 1);
					const s = 9 + f * 34;
					g.globalAlpha = (1 - f) * 0.5;
					g.drawImage(B().smoke, x - s / 2 + Math.sin(f * 5 + i) * 5 + f * 16, y - 18 - f * 52 - s / 2, s, s);
				}
				g.globalAlpha = 1;
			}
		}
	}
	/** Islands float above corruption but below the weather. */
	drawIsles(g: Ctx, v: View, t: number) {
		for (const h of this.L.inside(v.x - R, v.y - R, v.x + v.w + R, v.y + v.h + R)) {
			if (this.map.terrain[h] !== 'floating') continue;
			(
				[
					[-13, -14, 0.8],
					[11, 6, 1.05]
				] as const
			).forEach(([dx, dy, s], i) => {
				const key = h * 2 + i;
				let c = this.isles.get(key);
				if (!c) {
					const [k, x] = sheet(60, 60, 2);
					INK.isle(x, rng(key), this.T, 30, 24, s);
					this.isles.set(key, (c = k));
				}
				g.drawImage(c, this.L.x[h] + dx - 30, this.L.y[h] + dy - 24 + Math.sin(t * 0.9 + key * 1.7) * 3.2, 60, 60);
			});
		}
	}
}
