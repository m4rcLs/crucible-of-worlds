import { alive, hexesOf, type Game } from '#lib/engine/index.ts';

export interface Node {
	id: string;
	name: string;
	gone: boolean;
	cities: number;
	orders: string[];
	/** Radius, by cities and territory. */
	r: number;
	x: number;
	y: number;
}
export type Tie = { a: string; b: string; kind: 'descent' | 'alliance' | 'war' };

/** Peoples and what connects them, placed so that connected ones stand close together. The same world always gives the same picture. */
export function ties(s: Game, w: number, h: number): { nodes: Node[]; ties: Tie[] } {
	const races = Object.values(s.races);
	const cities = alive(s.cities);
	const orders = alive(s.orders);
	const links: Tie[] = [];
	for (const r of races) {
		if (r.parent && s.races[r.parent]) links.push({ a: r.parent, b: r.id, kind: 'descent' });
		for (const [id, kind] of Object.entries(r.relations))
			if (s.races[id] && !r.gone && !s.races[id].gone && r.id < id) links.push({ a: r.id, b: id, kind });
	}
	const n = races.length;
	const nodes = races.map((race, i): Node => {
		const own = cities.filter((c) => c.race === race.id && c.level > 0).length;
		const land = race.gone ? 0 : hexesOf(s, race.id).length;
		return {
			id: race.id,
			name: race.name,
			gone: race.gone,
			cities: own,
			orders: orders.filter((o) => o.race === race.id).map((o) => o.name),
			r: Math.min(30, 13 + Math.sqrt(own * 9 + land)),
			x: n === 1 ? 0 : Math.cos((i / n) * Math.PI * 2) * 100,
			y: n === 1 ? 0 : Math.sin((i / n) * Math.PI * 2) * 100
		};
	});
	const at = new Map(nodes.map((x) => [x.id, x]));
	const far = 120;
	for (let step = 0; step < 260 && n > 1; step++) {
		const heat = 14 * (1 - step / 260);
		const move = nodes.map(() => [0, 0]);
		for (let i = 0; i < n; i++)
			for (let j = 0; j < i; j++) {
				const dx = nodes[i].x - nodes[j].x || 0.1;
				const dy = nodes[i].y - nodes[j].y || 0.1;
				const d = Math.hypot(dx, dy);
				const f = (far * far) / d / d;
				move[i][0] += dx * f;
				move[i][1] += dy * f;
				move[j][0] -= dx * f;
				move[j][1] -= dy * f;
			}
		for (const l of links) {
			const [a, b] = [at.get(l.a)!, at.get(l.b)!];
			const [dx, dy] = [b.x - a.x, b.y - a.y];
			const f = Math.hypot(dx, dy) / far;
			const [i, j] = [nodes.indexOf(a), nodes.indexOf(b)];
			move[i][0] += dx * f;
			move[i][1] += dy * f;
			move[j][0] -= dx * f;
			move[j][1] -= dy * f;
		}
		nodes.forEach((x, i) => {
			// A gentle pull to the middle keeps lonely peoples in the picture.
			const [mx, my] = [move[i][0] - x.x * 0.5, move[i][1] - x.y * 0.5];
			const d = Math.hypot(mx, my) || 1;
			x.x += (mx / d) * Math.min(d, heat);
			x.y += (my / d) * Math.min(d, heat);
		});
	}
	// Fill the picture, with room for names below and at the sides.
	const side = 48;
	const top = 38;
	const low = 52;
	const fit = (k: 'x' | 'y', from: number, to: number) => {
		const all = nodes.map((x) => x[k]);
		const [min, max] = [Math.min(...all), Math.max(...all)];
		for (const x of nodes) x[k] = max - min < 1 ? (from + to) / 2 : from + ((x[k] - min) / (max - min)) * (to - from);
	};
	if (n) {
		fit('x', side, Math.max(side + 1, w - side));
		fit('y', top, Math.max(top + 1, h - low));
	}
	return { nodes, ties: links };
}
