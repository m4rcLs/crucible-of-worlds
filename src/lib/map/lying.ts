import { type Climate, has, type Terrain } from '#lib/engine/catalog.ts';
import { type Ctx, hash, INK, R, rng, TAU, type Theme, THEMES } from './ink.ts';
import type { Layout, Point } from './layout.ts';

/** What the weather finds in a hex. The same drought dries up a lake, withers a wood and cracks open ground. */
export type Cover = 'water' | 'air' | 'wood' | 'high' | 'bare' | 'open';
export function coverOf(t: Terrain): Cover {
	if (has(t, 'water')) return 'water';
	if (t === 'floating') return 'air';
	if (has(t, 'cover')) return 'wood';
	if (has(t, 'high')) return 'high';
	return has(t, 'barren') || t === 'canyon' || t === 'chasm' ? 'bare' : 'open';
}

const T: Theme = THEMES.clean;
const tone = (ink: string): Theme => ({ ...T, ink });

/** Places in a hex that keep their distance from each other. */
function spots(
	h: number,
	x: number,
	y: number,
	n: number,
	gap: number,
	seed: number
): [number, number, () => number][] {
	const q = rng(h * 31 + seed);
	const out: [number, number, () => number][] = [];
	for (let i = 0; i < n * 9 && out.length < n; i++) {
		const [dx, dy] = [(q() - 0.5) * 66, (q() - 0.5) * 74];
		if (Math.abs(dy) + Math.abs(dx) * 0.58 > 40) continue;
		if (out.some((o) => Math.hypot(o[0] - x - dx, o[1] - y - dy) < gap)) continue;
		out.push([x + dx, y + dy, rng(Math.floor(q() * 1e9))]);
	}
	return out;
}
/** A round shape with an uneven edge. */
function patch(g: Ctx, q: () => number, x: number, y: number, rx: number, ry: number) {
	const n = 9;
	const p = Array.from({ length: n }, (_, i): Point => {
		const r = 0.8 + q() * 0.35;
		return [x + Math.cos((i * TAU) / n) * rx * r, y + Math.sin((i * TAU) / n) * ry * r];
	});
	const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
	g.beginPath();
	g.moveTo(...mid(p[n - 1], p[0]));
	p.forEach((a, i) => g.quadraticCurveTo(...a, ...mid(a, p[(i + 1) % n])));
	g.closePath();
}
/** A net of uneven cells over the whole world. Its lines go on from hex to hex. */
function net(L: Layout, h: number, r: number, shake: number, draw: (cell: Point[], q: () => number) => void) {
	const w = r * Math.sqrt(3);
	const [x, y] = [L.x[h], L.y[h]];
	const corner = (u: number, v: number): Point => {
		const q = rng(hash(`${Math.round(u)}_${Math.round(v)}`));
		return [u + (q() - 0.5) * shake, v + (q() - 0.5) * shake];
	};
	for (let row = Math.floor((y - R) / (r * 1.5)); row * r * 1.5 < y + R; row++)
		for (let col = Math.floor((x - R) / w) - 1; col * w < x + R; col++) {
			const [u, v] = [col * w + (row & 1 ? w / 2 : 0), row * r * 1.5];
			if (L.at(u, v) !== h) continue;
			const cell = [0, 1, 2, 3, 4, 5].map((i) =>
				corner(u + r * Math.cos((i * TAU) / 6 - TAU / 4), v + r * Math.sin((i * TAU) / 6 - TAU / 4))
			);
			draw(cell, rng(hash(`${row}:${col}`)));
		}
}
const trace = (g: Ctx, p: Point[], close = true) => {
	g.beginPath();
	p.forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](...a));
	if (close) g.closePath();
};
/** Shrinks a cell towards its middle. */
const inner = (p: Point[], f: number): Point[] => {
	const x = p.reduce((n, a) => n + a[0], 0) / p.length;
	const y = p.reduce((n, a) => n + a[1], 0) / p.length;
	return p.map((a) => [x + (a[0] - x) * f, y + (a[1] - y) * f]);
};

function drought(g: Ctx, L: Layout, h: number, c: Cover) {
	const [x, y] = [L.x[h], L.y[h]];
	if (c === 'air') return;
	if (c === 'water') {
		// The water has sunk, and the bottom shows.
		for (const [u, v, q] of spots(h, x, y, 3, 27, 5)) {
			const [rx, ry] = [13 + q() * 9, 7 + q() * 4];
			patch(g, q, u, v, rx, ry);
			g.fillStyle = '#e9cd97';
			g.fill();
			g.lineWidth = 1.3;
			g.strokeStyle = '#8a5a26';
			g.stroke();
			INK.crack(g, q, tone('rgba(120,70,25,.9)'), u, v, 0.55);
		}
		return;
	}
	if (c === 'wood') {
		const dry = tone('#5a3517');
		const list = spots(h, x, y, 13, 11, 6).sort((a, b) => a[1] - b[1]);
		for (const [u, v, q] of list)
			if (q() < 0.42) {
				g.fillStyle = 'rgba(236,205,150,.92)';
				g.beginPath();
				g.ellipse(u, v + 2, 9, 7, 0, 0, TAU);
				g.fill();
				INK.dead(g, q, dry, u, v + 7, 1.05);
			} else INK.tree(g, q, dry, u, v, 5, ['#c98a3c', '#b9712f', '#d9a85a'][Math.floor(q() * 3)], 1);
		return;
	}
	// The land itself must stay recognisable, so many cells are left out where it has drawings of its own.
	const gaps = { high: 0.6, bare: 0.5, open: 0.3 }[c as 'open'];
	net(L, h, 12, 9, (cell, q) => {
		if (q() < gaps) return;
		const p = inner(cell, 0.95);
		trace(g, p);
		if (c === 'open') {
			g.fillStyle = ['rgba(250,222,164,.5)', 'rgba(214,150,80,.3)', 'rgba(236,192,124,.4)'][Math.floor(q() * 3)];
			g.fill();
		}
		g.lineWidth = 0.8 + q() * 0.8;
		g.strokeStyle = 'rgba(112,58,20,.78)';
		g.stroke();
	});
}
function heat(g: Ctx, L: Layout, h: number, c: Cover) {
	const [x, y] = [L.x[h], L.y[h]];
	for (const [u, v, q] of spots(h, x, y, 2, 30, 7)) {
		const r = 24 + q() * 14;
		const a = g.createRadialGradient(u, v, 0, u, v, r);
		const core = {
			water: '255,206,110',
			air: '255,206,110',
			wood: '255,140,40',
			high: '255,90,30',
			bare: '255,110,34',
			open: '255,150,44'
		}[c];
		a.addColorStop(0, `rgba(${core},.46)`);
		a.addColorStop(1, `rgba(${core},0)`);
		g.fillStyle = a;
		g.fillRect(u - r, v - r, 2 * r, 2 * r);
	}
	if (c === 'bare' || c === 'open')
		// Air mirrors the sky just above the ground.
		for (const [u, v, q] of spots(h, x, y, 3, 20, 8)) {
			const w = 9 + q() * 9;
			g.beginPath();
			for (const o of [0, 3.4]) {
				g.moveTo(u - w + o, v + o);
				g.quadraticCurveTo(u, v + o - 2.4, u + w - o * 2, v + o);
			}
			g.lineWidth = 2;
			g.strokeStyle = 'rgba(255,250,225,.95)';
			g.stroke();
			g.lineWidth = 0.7;
			g.strokeStyle = 'rgba(170,70,15,.75)';
			g.stroke();
		}
}
function frost(g: Ctx, L: Layout, h: number, c: Cover) {
	const [x, y] = [L.x[h], L.y[h]];
	if (c === 'water')
		// Pack ice, with dark water in the gaps.
		net(L, h, 21, 15, (cell, q) => {
			if (q() < 0.1) return;
			const p = inner(cell, 0.84 + q() * 0.08);
			trace(g, p);
			g.fillStyle = q() < 0.5 ? 'rgba(246,252,255,.93)' : 'rgba(226,242,250,.93)';
			g.fill();
			g.lineWidth = 1.2;
			g.strokeStyle = 'rgba(62,110,146,.9)';
			g.stroke();
			trace(
				g,
				[p[2], p[3], p[4]].map(([u, v]): Point => [u, v + 2.4]),
				false
			);
			g.lineWidth = 1.6;
			g.strokeStyle = 'rgba(105,155,190,.55)';
			g.stroke();
		});
	g.beginPath();
	for (const [u, v, q] of spots(h, x, y, c === 'water' ? 1 : 5, 19, 9)) {
		const s = q() * 9;
		const r = 5 + q() * 5;
		for (let i = 0; i < 6; i++) {
			const a = (i * TAU) / 6 + s;
			const [c1, d1] = [Math.cos(a), Math.sin(a)];
			g.moveTo(u, v);
			g.lineTo(u + c1 * r, v + d1 * r);
			for (const o of [-0.5, 0.5]) {
				g.moveTo(u + c1 * r * 0.6, v + d1 * r * 0.6);
				g.lineTo(u + c1 * r * 0.6 + Math.cos(a + o) * r * 0.32, v + d1 * r * 0.6 + Math.sin(a + o) * r * 0.32);
			}
		}
	}
	g.lineWidth = 3;
	g.strokeStyle = 'rgba(255,255,255,.75)';
	g.stroke();
	g.lineWidth = 1.1;
	g.strokeStyle = 'rgba(48,104,148,.9)';
	g.stroke();
}
function snow(g: Ctx, L: Layout, h: number, c: Cover) {
	const [x, y] = [L.x[h], L.y[h]];
	if (c === 'air') return;
	const cold = tone('#5c7488');
	if (c === 'wood') {
		const list = spots(h, x, y, 12, 11, 10).sort((a, b) => a[1] - b[1]);
		for (const [u, v, q] of list) INK.tree(g, q, cold, u, v, 5, q() < 0.8 ? '#fff' : '#e8f1f7', 1);
		return;
	}
	if (c === 'water') {
		// Single floes drift where frost would close the whole surface.
		net(L, h, 14, 9, (cell, q) => {
			if (q() < 0.62) return;
			trace(g, inner(cell, 0.6 + q() * 0.25));
			g.fillStyle = 'rgba(252,254,255,.95)';
			g.fill();
			g.lineWidth = 1.1;
			g.strokeStyle = 'rgba(70,112,146,.85)';
			g.stroke();
		});
		return;
	}
	// Drifts: white without an outline, only their shady side has a line.
	const list = spots(h, x, y, 5, c === 'high' ? 15 : 20, 11);
	for (const [u, v, q] of list) {
		const [rx, ry] = c === 'high' ? [9 + q() * 5, 4 + q() * 2.5] : [15 + q() * 9, 6 + q() * 4];
		patch(g, q, u, v, rx, ry);
		g.fillStyle = '#fff';
		g.fill();
		g.beginPath();
		g.moveTo(u - rx * 0.85, v + ry * 0.45);
		g.quadraticCurveTo(u - rx * 0.1, v + ry * 1.25, u + rx * 0.9, v + ry * 0.3);
		g.lineWidth = 1.3;
		g.strokeStyle = 'rgba(84,122,154,.75)';
		g.stroke();
	}
}
function wet(g: Ctx, L: Layout, h: number, c: Cover, storm: boolean) {
	const [x, y] = [L.x[h], L.y[h]];
	if (c === 'water') {
		if (!storm) return;
		// High waves with white crests.
		for (const [u, v, q] of spots(h, x, y, 4, 19, 12)) {
			const s = 8 + q() * 6;
			g.beginPath();
			g.moveTo(u - s, v + 3);
			g.quadraticCurveTo(u - s * 0.2, v - s * 1.05, u + s * 0.7, v - s * 0.3);
			g.quadraticCurveTo(u + s * 0.2, v - s * 0.35, u + s * 0.45, v + 3);
			g.closePath();
			g.fillStyle = 'rgba(88,116,150,.75)';
			g.fill();
			g.lineWidth = 1.2;
			g.strokeStyle = '#2c3850';
			g.stroke();
			g.beginPath();
			g.moveTo(u - s * 0.55, v - s * 0.3);
			g.quadraticCurveTo(u, v - s * 0.85, u + s * 0.7, v - s * 0.3);
			g.lineWidth = 2;
			g.strokeStyle = 'rgba(255,255,255,.9)';
			g.stroke();
		}
		return;
	}
	if (c !== 'bare' && c !== 'open') return;
	for (const [u, v, q] of spots(h, x, y, 3, 24, 13)) {
		const rx = 8 + q() * 8;
		patch(g, q, u, v, rx, rx * 0.42);
		g.fillStyle = storm ? 'rgba(92,116,146,.8)' : 'rgba(132,176,206,.85)';
		g.fill();
		g.lineWidth = 1;
		g.strokeStyle = 'rgba(38,62,92,.75)';
		g.stroke();
		g.beginPath();
		g.moveTo(u - rx * 0.4, v - 0.5);
		g.lineTo(u + rx * 0.25, v - 0.5);
		g.strokeStyle = 'rgba(255,255,255,.85)';
		g.stroke();
	}
}

/** Draws what the climate leaves on the ground of one hex. It never moves. */
export function lying(g: Ctx, L: Layout, h: number, kind: Climate, c: Cover) {
	if (kind === 'drought') drought(g, L, h, c);
	else if (kind === 'heat') heat(g, L, h, c);
	else if (kind === 'frost') frost(g, L, h, c);
	else if (kind === 'snow') snow(g, L, h, c);
	else if (kind === 'rain' || kind === 'storm') wet(g, L, h, c, kind === 'storm');
}

/** A bank of fog around the origin, with an outline like the clouds on old maps. */
export function bank(g: Ctx, flat: boolean) {
	const puffs = flat
		? [
				[-22, 1, 6],
				[-12, -2, 8],
				[1, -4, 9],
				[14, -1, 8],
				[24, 2, 5]
			]
		: [
				[-19, 2, 8],
				[-9, -5, 11],
				[5, -7, 12],
				[17, 0, 9]
			];
	const base = flat ? 6 : 9;
	const shape = new Path2D();
	for (const [x, y, r] of puffs) {
		shape.moveTo(x + r, y);
		shape.arc(x, y, r, 0, TAU);
	}
	const [a, b] = [puffs[0], puffs[puffs.length - 1]];
	shape.rect(a[0], 0, b[0] - a[0], base);
	// First all outlines, then the filling: only the outer half of the lines remains.
	g.lineJoin = 'round';
	g.lineWidth = 2.2;
	g.strokeStyle = 'rgba(84,98,112,.8)';
	g.stroke(shape);
	const f = g.createLinearGradient(0, -18, 0, base);
	f.addColorStop(0, '#ffffff');
	f.addColorStop(0.6, '#f3f6f8');
	f.addColorStop(1, '#cbd5dd');
	g.fillStyle = f;
	g.fill(shape);
	g.beginPath();
	for (const [x, y, r] of puffs.slice(1)) {
		g.moveTo(x - r * 0.55, y - r * 0.1);
		g.arc(x - r * 0.05, y, r * 0.55, Math.PI * 1.1, Math.PI * 1.75);
	}
	g.lineWidth = 1;
	g.strokeStyle = 'rgba(100,116,132,.6)';
	g.stroke();
}
