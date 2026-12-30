import { alive, livingAvatars, type Game } from '#lib/engine/index.ts';
import { SYMBOLS } from '#lib/icons.ts';
import { stamp } from './chunks.ts';
import { type Ctx, TAU } from './ink.ts';

const cache = new Map<string, Path2D>();
const symbol = (k: string) => cache.get(k) ?? cache.set(k, new Path2D(SYMBOLS[k] ?? SYMBOLS.star)).get(k)!;

export interface Token {
	t: 'city' | 'army' | 'order' | 'avatar' | 'artifact' | 'place';
	id: string;
	hex: number;
	name: string;
	color: string;
	symbol: string;
	/** City level, or number of equal things in the hex. */
	n: number;
	faded: boolean;
	kind?: string;
}
export type Drawn = HTMLCanvasElement | undefined;

/** Everything that stands on the map, in the order in which it is drawn. */
export function tokensOf(s: Game): Token[] {
	const out: Token[] = [];
	const seat = (id: string | null) => (id && s.seats[id]) || { color: '#5c5f66', symbol: 'star' };
	for (const p of Object.values(s.map?.places ?? {}))
		if (!p.region)
			out.push({
				t: 'place',
				id: p.id,
				hex: p.hexes[0],
				name: p.name,
				...pick(seat(p.by)),
				n: 1,
				faded: false,
				kind: p.kind
			});
	for (const c of alive(s.cities))
		out.push({ t: 'city', id: c.id, hex: c.hex, name: c.name, ...pick(seat(c.by)), n: c.level, faded: c.level === 0 });
	for (const x of alive(s.artifacts))
		if (x.place.t === 'hex')
			out.push({ t: 'artifact', id: x.id, hex: x.place.id, name: x.name, ...pick(seat(x.by)), n: 1, faded: false });
	const group = (list: { id: string; hex: number; name: string; by: string; faded: boolean }[], t: Token['t']) => {
		const by = new Map<string, Token>();
		for (const x of list) {
			const key = `${x.hex}:${x.by}:${x.faded}`;
			const old = by.get(key);
			if (old) old.n++;
			else by.set(key, { t, id: x.id, hex: x.hex, name: x.name, ...pick(seat(x.by)), n: 1, faded: x.faded });
		}
		out.push(...by.values());
	};
	group(
		alive(s.orders).map((o) => ({ ...o, faded: false })),
		'order'
	);
	group(
		alive(s.armies).map((m) => ({ ...m, faded: m.state === 'scattered' })),
		'army'
	);
	for (const v of livingAvatars(s))
		out.push({ t: 'avatar', id: v.id, hex: v.hex, name: v.name, ...pick(seat(v.by)), n: 1, faded: false });
	return out;
}
const pick = (x: { color: string; symbol: string }) => ({ color: x.color, symbol: x.symbol });

const INK = '#2e2a26';
const PAPER = '#fffdf6';

/** Position within the hex, so that different things do not cover each other. */
export function slot(k: Token, index: number): [number, number] {
	switch (k.t) {
		case 'city':
			return [0, 4];
		case 'place':
			return [0, 14];
		case 'army':
			return [-19 + index * 9, 21 - index * 2];
		case 'avatar':
			return [20 - index * 8, -20 + index * 3];
		case 'order':
			return [-21 + index * 8, -19 + index * 3];
		case 'artifact':
			return [21, 18];
	}
}

/** A round picture with its owner's colour as a ring. */
export function medal(g: Ctx, im: HTMLCanvasElement, x: number, y: number, r: number, color: string) {
	g.save();
	g.beginPath();
	g.arc(x, y, r, 0, TAU);
	g.fillStyle = PAPER;
	g.fill();
	g.shadowColor = 'transparent';
	g.save();
	g.clip();
	g.drawImage(im, x - r, y - r, r * 2, r * 2);
	g.restore();
	g.lineWidth = r * 0.2;
	g.strokeStyle = color;
	g.stroke();
	g.beginPath();
	g.arc(x, y, r * 1.12, 0, TAU);
	g.lineWidth = r * 0.07;
	g.strokeStyle = INK;
	g.stroke();
	g.restore();
}
/** The owner's symbol beside a picture, because a colour alone is not enough. */
function mark(g: Ctx, k: Token, x: number, y: number) {
	g.beginPath();
	g.arc(x, y, 6, 0, TAU);
	g.fillStyle = k.color;
	g.fill();
	g.lineWidth = 1;
	g.strokeStyle = PAPER;
	g.stroke();
	icon(g, k.symbol, x, y, 8);
}

/** Reaches from the middle of a symbol to its highest tower. */
const REACH = 40;
/** The same as `drawToken` without a picture, but from a stamp. Hundreds of symbols then cost hardly anything. */
export function stampToken(g: Ctx, k: Token, x: number, y: number, s: number, scale: number, grow = 1) {
	const name = [k.t, k.n, k.color, k.symbol, k.faded, k.kind].join();
	const c = stamp(name, REACH, s * scale, (o) => drawToken(o, k, 0, 0, 1), 0.25);
	const r = REACH * s * grow;
	g.drawImage(c, x - r, y - r, r * 2, r * 2);
}
export function drawToken(g: Ctx, k: Token, x: number, y: number, s: number, im?: Drawn) {
	g.save();
	g.translate(x, y);
	g.scale(s, s);
	g.lineJoin = g.lineCap = 'round';
	g.strokeStyle = INK;
	g.lineWidth = 1.6;
	g.shadowColor = 'rgba(30,20,10,.35)';
	g.shadowBlur = 3;
	g.shadowOffsetY = 1;
	if (k.faded) g.globalAlpha = 0.65;
	if (k.t === 'city') {
		city(g, k.n, k.color);
		if (im) medal(g, im, 0, -27, 13, k.color);
	} else if (k.t === 'place') landmark(g, k.kind ?? 'other');
	else if (k.t === 'army') {
		g.beginPath();
		g.moveTo(-8, 13);
		g.lineTo(-8, -13);
		g.stroke();
		g.beginPath();
		g.moveTo(-8, -13);
		g.lineTo(13, -13);
		g.lineTo(8, -6);
		g.lineTo(13, 1);
		g.lineTo(-8, 1);
		g.closePath();
		g.fillStyle = k.faded ? '#8d877d' : k.color;
		g.fill();
		g.shadowColor = 'transparent';
		g.stroke();
		icon(g, k.symbol, 0.5, -6, 10);
		if (k.faded) {
			g.beginPath();
			g.moveTo(-12, 12);
			g.lineTo(12, -14);
			g.lineWidth = 2;
			g.stroke();
		}
		count(g, k.n, 10, 8);
	} else if (k.t === 'avatar' && im) {
		medal(g, im, 0, 0, 15, k.color);
		mark(g, k, 11, 11);
	} else if (k.t === 'avatar') {
		g.beginPath();
		g.arc(0, 0, 12, 0, TAU);
		g.fillStyle = k.color;
		g.fill();
		g.shadowColor = 'transparent';
		g.lineWidth = 2.6;
		g.strokeStyle = '#f2cf63';
		g.stroke();
		g.lineWidth = 1;
		g.strokeStyle = INK;
		g.beginPath();
		g.arc(0, 0, 13.6, 0, TAU);
		g.stroke();
		icon(g, k.symbol, 0, 0, 14);
	} else if (k.t === 'order') {
		g.beginPath();
		g.moveTo(0, -12);
		g.lineTo(9, -3);
		g.lineTo(9, 10);
		g.lineTo(-9, 10);
		g.lineTo(-9, -3);
		g.closePath();
		g.fillStyle = k.color;
		g.fill();
		g.shadowColor = 'transparent';
		g.stroke();
		if (im) {
			g.save();
			g.clip();
			g.drawImage(im, -11, -12, 22, 22);
			g.restore();
			g.lineWidth = 2.4;
			g.strokeStyle = k.color;
			g.stroke();
			mark(g, k, -9, 9);
		} else icon(g, k.symbol, 0, 2.5, 11);
		count(g, k.n, 9, 9);
	} else {
		g.beginPath();
		g.moveTo(-6, -7);
		g.lineTo(6, -7);
		g.lineTo(10, -1);
		g.lineTo(0, 10);
		g.lineTo(-10, -1);
		g.closePath();
		g.fillStyle = '#7fd0e6';
		g.fill();
		g.shadowColor = 'transparent';
		g.stroke();
		g.beginPath();
		g.moveTo(-10, -1);
		g.lineTo(10, -1);
		g.moveTo(-3, -1);
		g.lineTo(0, 10);
		g.lineTo(3, -1);
		g.lineWidth = 1;
		g.stroke();
	}
	g.restore();
}

function count(g: Ctx, n: number, x: number, y: number) {
	if (n < 2) return;
	g.beginPath();
	g.arc(x, y, 6, 0, TAU);
	g.fillStyle = PAPER;
	g.fill();
	g.lineWidth = 1.2;
	g.strokeStyle = INK;
	g.stroke();
	g.fillStyle = INK;
	g.font = '700 9px system-ui, sans-serif';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillText(String(n), x, y + 0.5);
}
function icon(g: Ctx, k: string, x: number, y: number, size: number) {
	g.save();
	g.shadowColor = 'transparent';
	g.translate(x - size / 2, y - size / 2);
	g.scale(size / 24, size / 24);
	g.fillStyle = '#fff';
	g.fill(symbol(k), 'evenodd');
	g.restore();
}

function house(g: Ctx, x: number, y: number, w: number, h: number, roof: string) {
	g.beginPath();
	g.rect(x - w / 2, y - h, w, h);
	g.fillStyle = PAPER;
	g.fill();
	g.stroke();
	g.beginPath();
	g.moveTo(x - w / 2 - 2, y - h);
	g.lineTo(x, y - h - w * 0.55);
	g.lineTo(x + w / 2 + 2, y - h);
	g.closePath();
	g.fillStyle = roof;
	g.fill();
	g.stroke();
}
function tower(g: Ctx, x: number, y: number, w: number, h: number, roof: string) {
	g.beginPath();
	g.rect(x - w / 2, y - h, w, h);
	g.fillStyle = PAPER;
	g.fill();
	g.stroke();
	g.beginPath();
	g.moveTo(x - w / 2 - 2, y - h);
	g.lineTo(x, y - h - w * 1.4);
	g.lineTo(x + w / 2 + 2, y - h);
	g.closePath();
	g.fillStyle = roof;
	g.fill();
	g.stroke();
	g.beginPath();
	g.moveTo(x, y - h + 4);
	g.lineTo(x, y - h + 7);
	g.stroke();
}
function city(g: Ctx, level: number, c: string) {
	g.lineWidth = 1.5;
	if (level === 0) {
		g.beginPath();
		[-14, 8, -14, -6, -10, -2, -7, -9, -4, 0, 0, -3, 3, 2, 6, -8, 10, -4, 11, 1, 14, 3, 14, 8].forEach((_, i, a) => {
			if (i % 2 === 0) g[i ? 'lineTo' : 'moveTo'](a[i], a[i + 1]);
		});
		g.closePath();
		g.fillStyle = '#b6aea0';
		g.fill();
		g.stroke();
		return;
	}
	if (level === 1) {
		house(g, -7, 7, 10, 7, c);
		house(g, 7, 9, 11, 7, c);
		return;
	}
	if (level >= 4) {
		tower(g, -13, 6, 7, 20, c);
		tower(g, 13, 6, 7, 20, c);
	}
	if (level >= 3) tower(g, 0, 4, 8, level >= 4 ? 27 : 20, c);
	house(g, -11, 8, 10, 8, c);
	house(g, 11, 8, 10, 8, c);
	if (level === 2) house(g, 0, 5, 11, 12, c);
	g.beginPath();
	g.rect(-17, 3, 34, 8);
	g.fillStyle = PAPER;
	g.fill();
	g.stroke();
	g.beginPath();
	for (const x of [-17, -10, -3, 4, 11]) g.rect(x, 0, 4, 3);
	g.fill();
	g.stroke();
	g.beginPath();
	g.arc(0, 8, 3, Math.PI, 0);
	g.lineTo(3, 11);
	g.lineTo(-3, 11);
	g.closePath();
	g.fillStyle = INK;
	g.fill();
}
function landmark(g: Ctx, kind: string) {
	g.fillStyle = PAPER;
	g.beginPath();
	switch (kind) {
		case 'waterfall':
			g.rect(-10, -12, 20, 5);
			g.fill();
			g.stroke();
			g.beginPath();
			for (const x of [-6, -2, 2, 6]) {
				g.moveTo(x, -7);
				g.quadraticCurveTo(x + 1.5, 0, x, 8);
			}
			g.strokeStyle = '#2f7fa8';
			g.lineWidth = 2.2;
			break;
		case 'ruin':
			g.moveTo(-11, 9);
			g.lineTo(-11, -8);
			g.lineTo(-6, -8);
			g.lineTo(-6, 9);
			g.moveTo(-1, 9);
			g.lineTo(-1, -2);
			g.lineTo(2, -5);
			g.lineTo(4, -1);
			g.lineTo(4, 9);
			g.moveTo(8, 9);
			g.lineTo(8, 2);
			g.lineTo(12, 4);
			g.lineTo(12, 9);
			g.fill();
			break;
		case 'cave':
			g.moveTo(-14, 9);
			g.quadraticCurveTo(-10, -12, 1, -12);
			g.quadraticCurveTo(11, -11, 14, 9);
			g.closePath();
			g.fill();
			g.stroke();
			g.beginPath();
			g.arc(0, 9, 7, Math.PI, 0);
			g.fillStyle = INK;
			g.fill();
			break;
		case 'monolith':
			g.moveTo(-5, 10);
			g.lineTo(-4, -13);
			g.lineTo(3, -15);
			g.lineTo(6, 10);
			g.closePath();
			g.fill();
			g.stroke();
			g.beginPath();
			g.moveTo(-1, -7);
			g.lineTo(2, -4);
			g.lineTo(-1, -1);
			g.lineTo(2, 2);
			break;
		case 'gate':
			g.moveTo(-12, 10);
			g.lineTo(-12, -4);
			g.arc(0, -4, 12, Math.PI, 0);
			g.lineTo(12, 10);
			g.lineTo(7, 10);
			g.lineTo(7, -4);
			g.arc(0, -4, 7, 0, Math.PI, true);
			g.lineTo(-7, 10);
			g.closePath();
			g.fill();
			break;
		case 'tree':
			g.moveTo(-3, 11);
			g.lineTo(-2, 1);
			g.lineTo(2, 1);
			g.lineTo(3, 11);
			g.fill();
			g.stroke();
			g.beginPath();
			g.ellipse(0, -5, 13, 10, 0, 0, TAU);
			g.fillStyle = '#9cc283';
			g.fill();
			break;
		case 'town':
			for (const [x, top] of [
				[-13, -3],
				[-4, -10],
				[5, -4]
			]) {
				g.rect(x, top, 8, 10 - top);
				g.moveTo(x - 1, top);
				g.lineTo(x + 4, top - 5);
				g.lineTo(x + 9, top);
			}
			g.fill();
			break;
		case 'house':
			g.rect(-10, -1, 20, 11);
			g.moveTo(-13, -1);
			g.lineTo(0, -12);
			g.lineTo(13, -1);
			g.closePath();
			g.fill();
			g.moveTo(-3, 10);
			g.lineTo(-3, 3);
			g.arc(0, 3, 3, Math.PI, 0);
			g.lineTo(3, 10);
			break;
		case 'shrine':
			g.moveTo(-11, 10);
			g.lineTo(11, 10);
			g.lineTo(9, 5);
			g.lineTo(-9, 5);
			g.closePath();
			g.rect(-3, -6, 6, 11);
			g.fill();
			g.moveTo(5, -10);
			g.arc(0, -10, 5, 0, TAU);
			for (let i = 0; i < 8; i++) {
				const a = (i * TAU) / 8;
				g.moveTo(Math.cos(a) * 7, -10 + Math.sin(a) * 7);
				g.lineTo(Math.cos(a) * 9, -10 + Math.sin(a) * 9);
			}
			break;
		case 'lair':
			g.moveTo(-14, 10);
			g.quadraticCurveTo(-11, -12, 0, -12);
			g.quadraticCurveTo(11, -12, 14, 10);
			g.closePath();
			g.fill();
			g.stroke();
			g.beginPath();
			for (const x of [-5, 5]) {
				g.moveTo(x - 4, -4);
				g.lineTo(x + 4, x < 0 ? -1 : -4);
				g.lineTo(x + (x < 0 ? 1 : -1), 1);
				if (x > 0) g.lineTo(x - 4, -1);
			}
			g.moveTo(-8, 5);
			g.lineTo(-4, 9);
			g.lineTo(0, 5);
			g.lineTo(4, 9);
			g.lineTo(8, 5);
			g.fillStyle = INK;
			g.fill();
			break;
		case 'rumour':
			g.arc(0, 0, 12, 0, TAU);
			g.fill();
			g.setLineDash([3, 3]);
			g.stroke();
			g.setLineDash([]);
			g.beginPath();
			g.moveTo(-4, -4);
			g.bezierCurveTo(-4, -10, 5, -9, 4, -3);
			g.bezierCurveTo(3, 0, 0, 0, 0, 3);
			g.moveTo(0, 7);
			g.lineTo(0, 7.2);
			g.lineWidth = 2.4;
			break;
		case 'geyser':
			g.moveTo(-9, 10);
			g.quadraticCurveTo(0, 5, 9, 10);
			g.moveTo(-2, 6);
			g.quadraticCurveTo(-3, -6, -10, -10);
			g.moveTo(0, 6);
			g.lineTo(0, -13);
			g.moveTo(2, 6);
			g.quadraticCurveTo(3, -6, 10, -10);
			break;
		default:
			g.moveTo(0, -12);
			for (let i = 1; i < 10; i++) {
				const a = (i * TAU) / 10 - TAU / 4;
				const r = i % 2 ? 5 : 12;
				g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
			}
			g.closePath();
			g.fill();
	}
	g.stroke();
}
