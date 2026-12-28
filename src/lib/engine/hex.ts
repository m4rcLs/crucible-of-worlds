/** Pointy-top hexes in rows; every odd row is shifted half a hex to the right. A hex is its index y * w + x. */
export interface Size {
	w: number;
	h: number;
}

export const SIZES = {
	tiny: { w: 21, h: 14, area: 3 },
	small: { w: 30, h: 20, area: 3 },
	medium: { w: 45, h: 30, area: 3 },
	large: { w: 60, h: 40, area: 7 }
} as const;

/** Enough room for everybody without empty corners: about 150 hexes for each player, and never less than for two. */
export function sizeFor(players: number): Size {
	const w = Math.round(Math.sqrt(150 * Math.max(2, players) * 1.5));
	return { w, h: Math.round((w * 2) / 3) };
}

/** Possible area sizes; a player can go up step by step (D-62). */
export const AREAS = [1, 3, 7, 19] as const;

const even = [
	[1, 0],
	[0, -1],
	[-1, -1],
	[-1, 0],
	[-1, 1],
	[0, 1]
];
const odd = [
	[1, 0],
	[1, -1],
	[0, -1],
	[-1, 0],
	[0, 1],
	[1, 1]
];

/** Neighbour in direction 0 to 5 (east, then counter-clockwise), or -1 outside the map. */
export function step(m: Size, i: number, dir: number): number {
	const x = i % m.w;
	const y = (i - x) / m.w;
	const [dx, dy] = (y & 1 ? odd : even)[dir];
	const nx = x + dx;
	const ny = y + dy;
	return nx < 0 || ny < 0 || nx >= m.w || ny >= m.h ? -1 : ny * m.w + nx;
}

export function neighbours(m: Size, i: number): number[] {
	const out: number[] = [];
	for (let d = 0; d < 6; d++) {
		const n = step(m, i, d);
		if (n >= 0) out.push(n);
	}
	return out;
}

function cube(m: Size, i: number): [number, number] {
	const x = i % m.w;
	const y = (i - x) / m.w;
	return [x - (y - (y & 1)) / 2, y];
}

export function distance(m: Size, a: number, b: number): number {
	const [q1, r1] = cube(m, a);
	const [q2, r2] = cube(m, b);
	const dq = q1 - q2;
	const dr = r1 - r2;
	return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Hexes around a centre for an area size: 1, 3 (a triangle), 7 or 19. */
export function area(m: Size, centre: number, size: number): number[] {
	if (size <= 1) return [centre];
	if (size <= 3) return [centre, step(m, centre, 0), step(m, centre, 5)].filter((i) => i >= 0);
	const near = neighbours(m, centre);
	if (size <= 7) return [centre, ...near];
	return [...new Set([centre, ...near, ...near.flatMap((n) => neighbours(m, n))])];
}

export function connected(m: Size, hexes: number[]): boolean {
	if (hexes.length < 2) return true;
	const open = new Set(hexes);
	const queue = [hexes[0]];
	open.delete(hexes[0]);
	while (queue.length) {
		for (const n of neighbours(m, queue.pop()!)) if (open.delete(n)) queue.push(n);
	}
	return open.size === 0;
}

/** Is there a way from a to b over hexes that pass the test? The destination itself always passes. */
export function reachable(m: Size, a: number, b: number, pass: (i: number) => boolean): boolean {
	const seen = new Set([a]);
	const queue = [a];
	for (const at of queue) {
		if (at === b) return true;
		for (const n of neighbours(m, at)) {
			if (!seen.has(n) && (n === b || pass(n))) {
				seen.add(n);
				queue.push(n);
			}
		}
	}
	return false;
}

/** Groups of neighbouring hexes that share a property, for example one climate zone. */
export function zone(m: Size, start: number, same: (i: number) => boolean): number[] {
	const seen = new Set([start]);
	const queue = [start];
	for (const at of queue) {
		for (const n of neighbours(m, at)) {
			if (!seen.has(n) && same(n)) {
				seen.add(n);
				queue.push(n);
			}
		}
	}
	return queue;
}
