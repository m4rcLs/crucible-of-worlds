import type { Terrain } from '#lib/engine/catalog.ts';

/** Ink drawings for the landscape. All shapes are our own. */
export const R = 44;
export const HW = R * Math.sqrt(3);
export const TAU = Math.PI * 2;
export type Ctx = CanvasRenderingContext2D;
export type Look = 'clean' | 'atlas';
export interface Theme {
	ink: string;
	soft: string;
	paper: string;
	land: string;
	par: boolean;
}
export const THEMES: Record<Look, Theme> = {
	clean: { ink: '#3b3733', soft: 'rgba(59,55,51,.55)', paper: '#fbfaf5', land: '#fbfaf5', par: false },
	atlas: { ink: '#4b3420', soft: 'rgba(75,52,32,.5)', paper: '#f0e2c2', land: '#f4e8cc', par: true }
};
export const COL: Record<Terrain, string> = {
	sea: '#b9d3df',
	coast: '#cfe3e6',
	lake: '#bcd9e6',
	reef: '#bfe0da',
	grass: '#dde6bd',
	steppe: '#e8e2bb',
	forest: '#c5d8ae',
	jungle: '#a9cba0',
	enchanted: '#cdd2ea',
	mushroom: '#e4cfdc',
	swamp: '#c8cfae',
	hills: '#e3dfb4',
	woodhills: '#cddaa9',
	mountains: '#ddd5c7',
	peaks: '#e6e6ea',
	volcano: '#e0b9a8',
	canyon: '#ecc7a4',
	chasm: '#cdc3be',
	desert: '#f3e3b6',
	salt: '#f4efe5',
	waste: '#d9cbb2',
	ash: '#cbc8c6',
	tundra: '#dde4da',
	glacier: '#e6f3f9',
	crystal: '#ddd8f3',
	floating: '#c6dee8'
};

export const rng = (s: number) => () => {
	s = (s + 0x6d2b79f5) | 0;
	let t = Math.imul(s ^ (s >>> 15), 1 | s);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hash = (s: string) => {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
};
/** Canvas with a scaled context. */
export function sheet(w: number, h: number, d: number): [HTMLCanvasElement, Ctx] {
	const c = document.createElement('canvas');
	c.width = Math.max(1, Math.ceil(w * d));
	c.height = Math.max(1, Math.ceil(h * d));
	const x = c.getContext('2d')!;
	x.scale(d, d);
	x.lineCap = x.lineJoin = 'round';
	return [c, x];
}
export const INK: Record<string, (...a: any[]) => void> = {
	peak(g, q, T, x, y, s, o = {}) {
		const h = (19 + q() * 7) * s,
			w = (12 + q() * 4) * s,
			tx = x + (q() - 0.4) * 4 * s;
		const L = [
				[x - w, y],
				[x - w * 0.62, y - h * 0.28],
				[x - w * 0.38, y - h * 0.5],
				[tx - 1.5 * s, y - h * 0.86],
				[tx, y - h]
			],
			Ri = [
				[tx + w * 0.2, y - h * 0.72],
				[tx + w * 0.36, y - h * 0.62],
				[x + w * 0.62, y - h * 0.24],
				[x + w * 1.15, y + 1]
			].map((p) => [p[0] + (q() - 0.5) * 2, p[1] + (q() - 0.5) * 2]);
		g.beginPath();
		[...L, ...Ri].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
		g.fillStyle = o.fill || T.paper;
		g.fill();
		g.save();
		g.beginPath();
		[...L, [tx + 1.5 * s, y - h * 0.5], [x - w * 0.06, y - h * 0.3], [x + w * 0.12, y]].forEach((p, i) =>
			i ? g.lineTo(...p) : g.moveTo(...p)
		);
		g.closePath();
		if (o.dark) {
			g.fillStyle = o.dark;
			g.fill();
		}
		g.clip();
		g.beginPath();
		for (let i = 0; i < w * 2; i += 2.1) {
			g.moveTo(x - w + i + 5, y - h);
			g.lineTo(x - w + i - 7, y + 2);
		}
		g.lineWidth = 0.8;
		g.strokeStyle = T.ink;
		g.stroke();
		g.restore();
		if (o.snow) {
			g.beginPath();
			[
				[tx - w * 0.36, y - h * 0.6],
				[tx - 1.5 * s, y - h * 0.86],
				[tx, y - h],
				[tx + w * 0.2, y - h * 0.72],
				[tx + w * 0.4, y - h * 0.56],
				[tx + w * 0.2, y - h * 0.6],
				[tx + w * 0.06, y - h * 0.46],
				[tx - w * 0.12, y - h * 0.62]
			].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
			g.closePath();
			g.fillStyle = '#fff';
			g.fill();
			g.lineWidth = 0.9;
			g.stroke();
		}
		g.beginPath();
		[...L, ...Ri].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
		g.lineWidth = 1.5;
		g.strokeStyle = T.ink;
		g.stroke();
		g.beginPath();
		g.moveTo(x + w * 0.5, y - h * 0.18);
		g.lineTo(x + w * 0.72, y);
		g.moveTo(x + w * 0.24, y - h * 0.32);
		g.lineTo(x + w * 0.4, y - h * 0.06);
		g.lineWidth = 0.8;
		g.stroke();
	},
	hill(g, q, T, x, y, s, f) {
		const w = 12 * s,
			h = 8.5 * s;
		g.beginPath();
		g.moveTo(x - w, y);
		g.bezierCurveTo(x - w * 0.6, y - h * 1.2, x + w * 0.2, y - h * 1.5, x + w, y + 1);
		g.fillStyle = f || T.paper;
		g.fill();
		g.lineWidth = 1.3;
		g.strokeStyle = T.ink;
		g.stroke();
		g.beginPath();
		for (let i = 0; i < 4; i++) {
			g.moveTo(x - w * 0.74 + i * 2.6, y - h * (0.34 + i * 0.16));
			g.lineTo(x - w * 0.86 + i * 2.6, y - h * (0.04 + i * 0.1));
		}
		g.lineWidth = 0.8;
		g.stroke();
	},
	tree(g, q, T, x, y, r, f, trunk) {
		g.lineWidth = 1;
		g.strokeStyle = T.ink;
		if (trunk) {
			g.beginPath();
			g.moveTo(x - 0.5, y + r * 0.7);
			g.lineTo(x - 0.5, y + r * 2);
			g.moveTo(x + 1, y + r * 0.7);
			g.lineTo(x + 1, y + r * 1.9);
			g.stroke();
		}
		g.beginPath();
		g.ellipse(x, y, r * (0.92 + q() * 0.16), r * (1 + q() * 0.2), q() * 2, 0, TAU);
		g.fillStyle = f || T.paper;
		g.fill();
		g.stroke();
		g.beginPath();
		g.arc(x, y, r * 0.62, 0.5, 2.2);
		g.lineWidth = 0.8;
		g.stroke();
	},
	spiral(g, q, T, x, y, r, f) {
		INK.tree(g, q, T, x, y, r, f, 1);
		g.beginPath();
		for (let a = 0; a < 9; a += 0.4) g.lineTo(x + Math.cos(a) * r * 0.085 * a, y + Math.sin(a) * r * 0.085 * a);
		g.lineWidth = 0.9;
		g.stroke();
	},
	palm(g, q, T, x, y, s, c) {
		const l = (q() - 0.5) * 5;
		g.strokeStyle = T.ink;
		g.lineWidth = 1.4;
		g.beginPath();
		g.moveTo(x, y);
		g.quadraticCurveTo(x + l * 0.2, y - 7 * s, x + l, y - 11 * s);
		g.stroke();
		for (let i = 0; i < 7; i++) {
			const a = Math.PI + (i * Math.PI) / 6 + (q() - 0.5) * 0.3,
				e = 8 * s;
			g.beginPath();
			g.moveTo(x + l, y - 11 * s);
			g.quadraticCurveTo(
				x + l + Math.cos(a) * e * 0.7,
				y - 13 * s + Math.sin(a) * e * 0.8,
				x + l + Math.cos(a) * e,
				y - 8.5 * s + Math.sin(a) * e * 0.45
			);
			g.strokeStyle = c || T.ink;
			g.lineWidth = 2;
			g.stroke();
			g.strokeStyle = T.ink;
			g.lineWidth = 0.7;
			g.stroke();
		}
	},
	shroom(g, q, T, x, y, s, c) {
		g.strokeStyle = T.ink;
		g.lineWidth = 1.2;
		g.beginPath();
		g.moveTo(x - 2 * s, y - 7 * s);
		g.quadraticCurveTo(x - 1.4 * s, y - 3 * s, x - 2.6 * s, y);
		g.lineTo(x + 2.6 * s, y);
		g.quadraticCurveTo(x + 1.4 * s, y - 3 * s, x + 2 * s, y - 7 * s);
		g.fillStyle = T.paper;
		g.fill();
		g.stroke();
		g.beginPath();
		g.moveTo(x - 9 * s, y - 6 * s);
		g.bezierCurveTo(x - 8 * s, y - 17 * s, x + 8 * s, y - 17 * s, x + 9 * s, y - 6 * s);
		g.quadraticCurveTo(x, y - 9 * s, x - 9 * s, y - 6 * s);
		g.fillStyle = c || T.paper;
		g.fill();
		g.stroke();
		g.beginPath();
		[
			[-4, -10],
			[1, -12],
			[5, -9]
		].forEach((p) => {
			g.moveTo(x + p[0] * s + 1.2, y + p[1] * s);
			g.arc(x + p[0] * s, y + p[1] * s, 1.2 * s, 0, TAU);
		});
		g.lineWidth = 0.8;
		g.stroke();
	},
	tuft(g, q, T, x, y, s = 1, base) {
		g.strokeStyle = T.ink;
		g.lineWidth = 1.1;
		g.beginPath();
		g.moveTo(x, y);
		g.lineTo(x + (q() - 0.5), y - 9 * s);
		g.moveTo(x - 1, y);
		g.lineTo(x - 5 * s, y - 6 * s);
		g.moveTo(x + 1, y);
		g.lineTo(x + 5 * s, y - 6 * s);
		if (base) {
			g.moveTo(x - 8 * s, y + 1);
			g.lineTo(x + 8 * s, y + 1);
		}
		g.stroke();
	},
	dash(g, q, T, x, y, l, sl = 0) {
		g.strokeStyle = T.ink;
		g.lineWidth = 0.9;
		g.beginPath();
		g.moveTo(x - l / 2, y + sl);
		g.quadraticCurveTo(x, y + (q() - 0.5) * 2, x + l / 2, y - sl);
		g.stroke();
	},
	arc(g, q, T, x, y, w) {
		g.strokeStyle = T.ink;
		g.lineWidth = 1;
		g.beginPath();
		g.moveTo(x - w, y);
		g.quadraticCurveTo(x, y - w * 0.8, x + w, y);
		g.stroke();
	},
	dead(g, q, T, x, y, s) {
		g.strokeStyle = T.ink;
		g.lineWidth = 1.4;
		const b = (x: number, y: number, a: number, l: number, d: number) => {
			const u = x + Math.cos(a) * l,
				v = y + Math.sin(a) * l;
			g.beginPath();
			g.moveTo(x, y);
			g.lineTo(u, v);
			g.lineWidth = 0.6 + d * 0.4;
			g.stroke();
			if (d) for (const k of [-0.6, 0.5]) b(u, v, a + k + (q() - 0.5) * 0.5, l * 0.66, d - 1);
		};
		b(x, y, -Math.PI / 2, 7 * s, 2);
	},
	crack(g, q, T, x, y, s) {
		g.strokeStyle = T.ink;
		for (let k = 0; k < 3; k++) {
			let a = k * 2.1 + q(),
				u = x,
				v = y;
			g.beginPath();
			g.moveTo(u, v);
			for (let i = 0; i < 4; i++) {
				a += (q() - 0.5) * 1.3;
				u += Math.cos(a) * 5.5 * s;
				v += Math.sin(a) * 4 * s;
				g.lineTo(u, v);
			}
			g.lineWidth = 1;
			g.stroke();
		}
	},
	crystal(g, q, T, x, y, s, c) {
		for (const [dx, k, t] of [
			[-5, 0.7, -0.28],
			[6, 0.75, 0.3],
			[0, 1.15, 0]
		]) {
			g.save();
			g.translate(x + dx * s, y);
			g.rotate(t);
			const w = 3.6 * s * k,
				h = 19 * s * k;
			g.beginPath();
			g.moveTo(-w, 0);
			g.lineTo(-w * 1.15, -h * 0.68);
			g.lineTo(0, -h);
			g.lineTo(w * 1.15, -h * 0.68);
			g.lineTo(w, 0);
			g.closePath();
			g.fillStyle = c || T.paper;
			g.fill();
			g.strokeStyle = T.ink;
			g.lineWidth = 1.2;
			g.stroke();
			g.beginPath();
			g.moveTo(-w * 0.2, 0);
			g.lineTo(-w * 0.3, -h * 0.66);
			g.lineTo(0, -h);
			g.moveTo(-w * 1.15, -h * 0.68);
			g.lineTo(-w * 0.3, -h * 0.62);
			g.lineTo(w * 1.15, -h * 0.68);
			g.lineWidth = 0.8;
			g.stroke();
			g.beginPath();
			for (let i = 1; i < 5; i++) {
				g.moveTo(-w * 0.95, -h * 0.14 * i);
				g.lineTo(-w * 0.35, -h * 0.14 * i + 3);
			}
			g.stroke();
			g.restore();
		}
	},
	coral(g, q, T, x, y, s, c) {
		const b = (x: number, y: number, a: number, l: number, d: number) => {
			const u = x + Math.cos(a) * l,
				v = y + Math.sin(a) * l;
			g.beginPath();
			g.moveTo(x, y);
			g.lineTo(u, v);
			g.lineWidth = 1 + d * 0.7;
			g.strokeStyle = c || T.ink;
			g.stroke();
			if (d) for (const k of [-0.55, 0.55]) b(u, v, a + k, l * 0.75, d - 1);
			else {
				g.beginPath();
				g.arc(u, v, 1.2, 0, TAU);
				g.stroke();
			}
		};
		b(x, y, -Math.PI / 2, 5.5 * s, 2);
	},
	ice(g, q, T, x, y, s) {
		const p = [];
		for (let i = 0; i <= 6; i++) p.push([x - 17 * s + i * 5.6 * s, y - (i % 2 ? 15 + q() * 6 : 8 + q() * 4) * s]);
		g.beginPath();
		g.moveTo(x - 19 * s, y);
		p.forEach((a) => g.lineTo(...a));
		g.lineTo(x + 19 * s, y);
		g.closePath();
		g.fillStyle = T.par ? T.paper : '#fbfeff';
		g.fill();
		g.strokeStyle = T.ink;
		g.lineWidth = 1.3;
		g.stroke();
		g.beginPath();
		p.forEach((a, i) => {
			if (i % 2) {
				g.moveTo(...a);
				g.lineTo(a[0] - 2 * s, y - 2);
				g.moveTo(a[0] - 1.4 * s, a[1] + 6 * s);
				g.lineTo(a[0] - 5 * s, y - 3);
			}
		});
		g.lineWidth = 0.8;
		g.stroke();
	},
	volcano(g, q, T, h) {
		const x = h.x,
			y = h.y + 22,
			P = new Path2D();
		[
			[x - 31, y],
			[x - 22, y - 11],
			[x - 17, y - 20],
			[x - 8, y - 37],
			[x - 3, y - 34],
			[x + 3, y - 35],
			[x + 8, y - 38],
			[x + 15, y - 23],
			[x + 20, y - 13],
			[x + 32, y + 1]
		].forEach((p, i) => P[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
		g.fillStyle = T.par ? T.paper : '#c9a294';
		g.fill(P);
		g.save();
		g.clip(P);
		g.beginPath();
		for (let i = 0; i < 27; i += 2.2) {
			g.moveTo(x - 22 + i + 8, y - 40);
			g.lineTo(x - 32 + i - 4, y + 2);
		}
		g.lineWidth = 0.9;
		g.strokeStyle = T.ink;
		g.stroke();
		g.beginPath();
		g.moveTo(x - 1, y - 34);
		g.bezierCurveTo(x + 7, y - 24, x - 3, y - 18, x + 5, y - 6);
		g.moveTo(x + 5, y - 34);
		g.bezierCurveTo(x + 8, y - 26, x + 14, y - 20, x + 13, y - 12);
		g.lineWidth = 2.6;
		g.strokeStyle = T.par ? '#7b3a1c' : '#d9531e';
		g.stroke();
		g.restore();
		g.lineWidth = 1.6;
		g.strokeStyle = T.ink;
		g.stroke(P);
		g.beginPath();
		g.ellipse(x, y - 36, 8, 2.6, 0, 0, TAU);
		g.fillStyle = T.par ? '#7b3a1c' : '#d9531e';
		g.fill();
		g.lineWidth = 1.1;
		g.stroke();
	},
	rift(g, q, T, h, wd, fill, cliff) {
		const jag = cliff < 9,
			n = jag ? 9 : 16,
			p = [];
		for (let i = 0; i <= n; i++) {
			const u = i / n;
			p.push(
				jag
					? [h.x - 34 + u * 68, h.y + (i % 2 ? -5 : 5) + (u - 0.5) * 16 + (q() - 0.5) * 4]
					: [h.x + Math.sin(u * 7 + h.r) * 13, h.y - 34 + u * 68]
			);
		}
		const W = (i: number) => wd * Math.min(1, Math.sin((Math.PI * (i + 0.12)) / (n + 0.24)) * 1.5) * (0.85 + q() * 0.3),
			A = p.map((a, i) => (jag ? [a[0] + 2, a[1] - W(i)] : [a[0] - W(i), a[1]])),
			C = p.map((a, i) => (jag ? [a[0] - 2, a[1] + W(i) * 0.8] : [a[0] + W(i), a[1]])),
			B = [...C].reverse();
		g.beginPath();
		[...A, ...B].forEach((a, i) => (i ? g.lineTo(...a) : g.moveTo(...a)));
		g.closePath();
		g.fillStyle = fill;
		g.fill();
		g.save();
		g.clip();
		if (jag) {
			g.beginPath();
			A.forEach((a) => {
				for (const o of [-4, -1, 2]) {
					g.moveTo(a[0] + o, a[1] - 2);
					g.lineTo(a[0] + o, a[1] + 4 + q() * 5);
				}
			});
			g.strokeStyle = 'rgba(255,255,255,.4)';
			g.lineWidth = 0.9;
			g.stroke();
		} else {
			g.beginPath();
			p.forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](a[0] + 1, a[1]));
			g.strokeStyle = T.par ? T.paper : '#8fc0d6';
			g.lineWidth = 3.4;
			g.stroke();
			g.beginPath();
			A.forEach((a) => {
				for (const o of [0, 2.2]) {
					g.moveTo(a[0] - 1, a[1] + o);
					g.lineTo(a[0] + 6.5, a[1] + o + 1.5);
				}
			});
			g.strokeStyle = T.ink;
			g.lineWidth = 0.8;
			g.stroke();
		}
		g.restore();
		g.beginPath();
		[...A, ...B].forEach((a, i) => (i ? g.lineTo(...a) : g.moveTo(...a)));
		g.closePath();
		g.strokeStyle = T.ink;
		g.lineWidth = 1.5;
		g.stroke();
		g.beginPath();
		[...A.filter((_, i) => i % 2), ...C.filter((_, i) => !(i % 2))].forEach((a) => {
			const d = a[0] < h.x ? -1 : 1;
			if (jag) {
				g.moveTo(a[0], a[1]);
				g.lineTo(a[0] + d * 3, a[1] + (a[1] < h.y ? -6 : 6));
			} else {
				g.moveTo(a[0] + d * 3, a[1]);
				g.lineTo(a[0] + d * 9, a[1] - 1.5);
			}
		});
		g.lineWidth = 0.9;
		g.stroke();
	},
	isle(g, q, T, x, y, s) {
		const P = new Path2D();
		P.moveTo(x - 14 * s, y);
		P.quadraticCurveTo(x, y - 6 * s, x + 14 * s, y);
		P.lineTo(x + 8 * s, y + 7 * s);
		P.lineTo(x + 4 * s, y + 9 * s);
		P.lineTo(x + 1 * s, y + 18 * s);
		P.lineTo(x - 4 * s, y + 10 * s);
		P.lineTo(x - 9 * s, y + 7 * s);
		P.closePath();
		g.fillStyle = T.par ? T.paper : '#d8c6a6';
		g.fill(P);
		g.save();
		g.clip(P);
		g.beginPath();
		for (let i = 0; i < 18; i += 2.2) {
			g.moveTo(x - 13 * s + i, y + 2);
			g.lineTo(x - 16 * s + i, y + 18 * s);
		}
		g.lineWidth = 0.8;
		g.strokeStyle = T.ink;
		g.stroke();
		g.restore();
		g.lineWidth = 1.3;
		g.strokeStyle = T.ink;
		g.stroke(P);
		for (const [dx, dy] of [
			[-5, -6],
			[2, -8],
			[7, -5]
		])
			INK.tree(g, q, T, x + dx * s, y + dy * s, 3.8 * s, T.par ? 0 : '#b5cf9c', 1);
	}
};

const F = (T: Theme, c: string) => (T.par ? T.paper : c);
/** Spacing, spread within the hex, drawing. */
export const SYM: Partial<Record<Terrain, [number, number, (...a: any[]) => void]>> = {
	forest: [8.6, 1, (g, q, T, x, y, e) => INK.tree(g, q, T, x, y, 4.7, F(T, '#b3cc98'), e)],
	enchanted: [12.5, 0.98, (g, q, T, x, y) => INK.spiral(g, q, T, x, y, 6, F(T, '#b5bfe6'))],
	jungle: [13, 0.95, (g, q, T, x, y) => INK.palm(g, q, T, x, y + 6, 0.95, T.par ? 0 : '#5d9a58')],
	mushroom: [18, 0.85, (g, q, T, x, y) => INK.shroom(g, q, T, x, y + 7, 0.75 + q() * 0.45, F(T, '#d58fae'))],
	swamp: [19, 0.95, (g, q, T, x, y) => (q() < 0.62 ? INK.tuft(g, q, T, x, y + 3, 0.9, 1) : INK.arc(g, q, T, x, y, 9))],
	grass: [25, 0.9, (g, q, T, x, y) => INK.tuft(g, q, T, x, y + 3, 0.55)],
	steppe: [14, 1, (g, q, T, x, y) => INK.dash(g, q, T, x, y, 9 + q() * 9)],
	hills: [21, 0.9, (g, q, T, x, y) => INK.hill(g, q, T, x, y + 4, 0.85 + q() * 0.4, F(T, '#eae7c4'))],
	woodhills: [
		16,
		0.92,
		(g, q, T, x, y) =>
			q() < 0.5
				? INK.hill(g, q, T, x, y + 4, 0.9 + q() * 0.3, F(T, '#d9e3b8'))
				: (INK.tree(g, q, T, x - 4, y, 4.2, F(T, '#a9c78d'), 1),
					INK.tree(g, q, T, x + 4, y + 2, 4.2, F(T, '#a9c78d'), 1))
	],
	mountains: [21, 0.95, (g, q, T, x, y) => INK.peak(g, q, T, x, y + 9, 0.75 + q() * 0.35, { fill: F(T, '#ece6da') })],
	peaks: [
		27,
		0.9,
		(g, q, T, x, y) =>
			INK.peak(g, q, T, x, y + 15, 1.35 + q() * 0.35, { fill: F(T, '#f3f3f6'), dark: T.par ? 0 : '#c9cad6', snow: 1 })
	],
	desert: [
		21,
		0.98,
		(g, q, T, x, y) => {
			INK.arc(g, q, T, x, y + 3, 11);
			g.fillStyle = T.ink;
			for (let i = 0; i < 6; i++) {
				g.beginPath();
				g.arc(x - 8 + i * 3.2, y + 7 + (q() - 0.5) * 3, 0.75, 0, TAU);
				g.fill();
			}
		}
	],
	salt: [
		23,
		1,
		(g, q, T, x, y) => {
			g.strokeStyle = T.ink;
			g.lineWidth = 0.9;
			g.beginPath();
			for (let i = 0; i <= 6; i++) {
				const a = (i * TAU) / 6 + 0.2,
					r = 11 + ((i * 7) % 3);
				g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r * 0.72);
			}
			g.stroke();
		}
	],
	waste: [23, 0.95, (g, q, T, x, y) => INK.crack(g, q, T, x, y, 1)],
	ash: [
		20,
		0.92,
		(g, q, T, x, y) =>
			q() < 0.72
				? INK.dead(g, q, T, x, y + 9, 0.95)
				: ((g.fillStyle = T.soft), g.beginPath(), g.ellipse(x, y, 6, 2.2, 0, 0, TAU), g.fill())
	],
	tundra: [
		17,
		1,
		(g, q, T, x, y) =>
			q() < 0.5
				? INK.arc(g, q, T, x, y, 6)
				: ((g.fillStyle = T.ink),
					[-4, 0, 4].forEach((d) => {
						g.beginPath();
						g.arc(x + d, y + (q() - 0.5) * 4, 0.8, 0, TAU);
						g.fill();
					}))
	],
	glacier: [27, 0.85, (g, q, T, x, y) => INK.ice(g, q, T, x, y + 8, 0.8 + q() * 0.3)],
	crystal: [24, 0.88, (g, q, T, x, y) => INK.crystal(g, q, T, x, y + 9, 0.75 + q() * 0.35, F(T, '#b9aeea'))],
	reef: [22, 0.85, (g, q, T, x, y) => INK.coral(g, q, T, x, y + 6, 0.85 + q() * 0.3, T.par ? 0 : '#c2675d')]
};
