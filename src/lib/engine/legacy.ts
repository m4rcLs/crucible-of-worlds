import * as C from './catalog.ts';
import { has, type Terrain } from './catalog.ts';
import { seeded } from './generator.ts';
import { area, distance, neighbours } from './hex.ts';
import { akin } from './regions.ts';
import type { Tx } from './tx.ts';
import type { Action, Before, Condition, Game, Lang, Relic, SeatId, WorldMap } from './types.ts';

/**
 * A thousand years later: a new world on the map of an old one. Everything that was there has become something else,
 * and the group decides about it before the first round.
 */

/** What can have become of a thing. The last one of each means that nobody remembers it. */
export const BECAME = {
	race: ['lives', 'gone'],
	city: ['stands', 'ruin', 'gone'],
	order: ['endures', 'gone'],
	avatar: ['saint', 'monster', 'gone'],
	artifact: ['hidden', 'gone']
} as const;
export type RelicKind = keyof typeof BECAME;
export const relicKinds = Object.keys(BECAME) as RelicKind[];
/** How much the land changes. */
export const weathers = ['none', 'little', 'much'] as const;
/** What stands on the map for it. */
const SIGN: Record<string, (typeof C.remains)[number] | 'ruin'> = {
	stands: 'town',
	ruin: 'ruin',
	endures: 'house',
	saint: 'shrine',
	monster: 'lair',
	hidden: 'rumour'
};
export const MAX_RELICS = 400;
/** Hexes in which a hidden artifact can lie. */
const HAUNT = 19;

const pick = <T>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)];

/* Names. A thousand years of careless speech wear them down. */

const SHIFTS: [RegExp, string][] = [
	[/(.)\1/g, '$1'],
	[/th/g, 'd'],
	[/ph/g, 'f'],
	[/ck/g, 'k'],
	[/(?<=[aeiouäöü])t(?=[aeiouäöü])/g, 'd'],
	[/(?<=[aeiouäöü])k(?=[aeiouäöü])/g, 'g'],
	[/(?<=[aeiouäöü])p(?=[aeiouäöü])/g, 'b'],
	// Never the first vowel, or too little would be left to say.
	[/(?<=[aeiouyäöü].*)[aeiou](?=[rln][aeiou])/g, ''],
	[/nt/g, 'nd'],
	[/mb/g, 'm'],
	[/(?<=[a-zäöüß]{3})(?:burg|borough)$/, 'bur'],
	[/(?<=[a-zäöüß]{3})(?:heim|ham)$/, 'um'],
	[/(?<=[a-zäöüß]{3})(?:stadt|stead)$/, 'st'],
	[/(?<=[a-zäöüß]{3})(?:furt|ford)$/, 'fer'],
	[/(?<=[a-zäöüß]{3})(?:ia|ea|us|um|is|en|on|or|ar)$/, ''],
	[/(?<=[a-zäöüß]{3})[aeiouy]$/, ''],
	[/(?<=[a-zäöüß]{2}[abd-zäöüß])[dtgkb]$/, ''],
	[/ae|ai|ei/g, 'e'],
	[/au|ou/g, 'o'],
	[/(?<=.)v/g, 'w'],
	[/(?<=.)z/g, 's']
];
const SMALL = /^(the|of|and|der|die|das|des|dem|den|von|vom|und|cult|kult|order|orden)$/i;

function wearWord(word: string, rnd: () => number): string {
	const small = word.toLowerCase();
	const open = SHIFTS.filter(([re]) => small.search(re) >= 0);
	let out = small;
	for (let i = 0; i < 2 && open.length; i++) {
		const [[re, to]] = open.splice(Math.floor(rnd() * open.length), 1);
		const next = out.replace(re, to);
		// What is left has to stay a word that somebody can say.
		if (next.length >= 3 && /[aeiouyäöü]/.test(next) && !/[^aeiouyäöü]{4}/.test(next)) out = next;
	}
	return out === small ? word : word[0] === word[0].toUpperCase() ? out[0].toUpperCase() + out.slice(1) : out;
}
export function wear(name: string, lang: Lang, rnd: () => number, used: Set<string> = new Set()): string {
	const parts = name.split(/(\s+|-)/);
	const open = parts.flatMap((w, i) => (w.length > 3 && !SMALL.test(w) ? [i] : []));
	for (let i = 0; i < 12 && open.length; i++) {
		// In "The Company of Whitewatch" only the end wears down. The rest are words that people still know.
		const at = i < 8 ? open.at(-1)! : pick(open, rnd);
		const out = parts.map((w, n) => (n === at ? wearWord(w, rnd) : w)).join('');
		if (out !== name && !used.has(out.toLowerCase())) return out;
	}
	return `${lang === 'de' ? 'Alt-' : 'Old '}${name}`.slice(0, 60);
}

/* The land. */

/** The land after a thousand years. The same seed always gives the same land. */
export function weather(old: WorldMap, much: Before['wear'], seed: number, keep: ReadonlySet<number>): WorldMap {
	const rate = { none: 0, little: 0.1, much: 0.25 }[much];
	if (!rate) return old;
	const rnd = seeded(seed);
	const was = old.terrain;
	const now = was.slice();
	const wet = (t: Terrain) => has(t, 'water');
	const low = (t: Terrain) => !wet(t) && !has(t, 'high') && !has(t, 'impassable');
	const wood = (t: Terrain) => t === 'forest' || t === 'jungle';
	const plain = (t: Terrain) => t === 'grass' || t === 'steppe';
	const most = (list: Terrain[]): Terrain | undefined => {
		const n = new Map<Terrain, number>();
		for (const t of list) n.set(t, (n.get(t) ?? 0) + 1);
		return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
	};
	const coast = was.includes('coast');
	was.forEach((t, i) => {
		// Always the same number of random numbers, so that one change does not turn over all others.
		const [a, b] = [rnd(), rnd()];
		const near = neighbours(old, i).map((n) => was[n]);
		const water = near.filter(wet);
		const dry = near.filter((x) => !wet(x));
		if (wet(t)) {
			if (dry.length > 1 && a < rate * 0.6) now[i] = most(dry.filter(low)) ?? t;
		} else if (low(t) && water.length && dry.length > 1 && !keep.has(i) && a < rate * 0.6) {
			now[i] = coast && water.includes('sea') ? 'coast' : most(water)!;
		} else if (wood(t)) {
			if (near.some(plain) && b < rate) now[i] = most(near.filter(plain))!;
		} else if (plain(t)) {
			const trees = near.filter(wood);
			if (trees.length && b < (rate * trees.length) / 2.5) now[i] = most(trees)!;
		}
	});
	// Shallow water follows the new coast.
	if (coast && was.includes('sea')) {
		const land = now.map((t) => !wet(t));
		now.forEach((t, i) => {
			const near = neighbours(old, i);
			if (![i, ...near].some((n) => now[n] !== was[n])) return;
			const shore = near.some((n) => land[n]);
			if (t === 'sea' && shore) now[i] = 'coast';
			else if (t === 'coast' && !shore) now[i] = 'sea';
		});
	}
	const rivers: WorldMap['rivers'] = {};
	for (const r of Object.values(old.rivers)) {
		const path = r.hexes.slice();
		for (let i = 1; i < path.length - 1; i++) {
			const [a, b] = [rnd(), rnd()];
			if (a >= rate * 1.4) continue;
			const next = neighbours(old, path[i + 1]);
			const ways = neighbours(old, path[i - 1]).filter(
				(h) => next.includes(h) && !path.includes(h) && !wet(now[h]) && !has(now[h], 'impassable')
			);
			if (ways.length) path[i] = ways[Math.floor(b * ways.length)];
		}
		// It ends where it meets the water now.
		while (path.length > 1 && wet(now[path[0]]) && wet(now[path[1]])) path.shift();
		const mouth = path.findIndex((h, i) => i > 0 && wet(now[h]));
		if (mouth > 0) path.length = mouth + 1;
		else if (wet(was[r.hexes.at(-1)!])) {
			const sea = neighbours(old, path.at(-1)!).find((h) => wet(now[h]));
			if (sea !== undefined) path.push(sea);
		}
		if (path.length > 1) rivers[r.id] = { ...r, hexes: path };
	}
	const places = Object.fromEntries(
		Object.values(old.places).map((p) => {
			const left = p.region ? p.hexes.filter((h) => akin(was[h], now[h])) : p.hexes;
			return [p.id, { ...p, hexes: left.length ? left : p.hexes }];
		})
	);
	return { ...old, terrain: now, rivers, places };
}

/* What became of everything. */

const DARK: readonly string[] = ['undead', 'demon', 'spider', 'serpent', 'wyrm'];
function odds(x: Relic): [string, number][] {
	switch (x.t) {
		case 'race':
			return x.lost
				? [['gone', 1]]
				: [
						['lives', 4],
						['gone', 1]
					];
		case 'city':
			return x.level
				? [
						['stands', 1 + x.level],
						['ruin', 3],
						['gone', 1]
					]
				: [
						['ruin', 2],
						['gone', 1]
					];
		case 'order':
			return [
				['endures', 2],
				['gone', 3]
			];
		case 'avatar':
			return [
				['saint', x.align > 1 ? 5 : x.align < -1 ? 0.5 : 2],
				['monster', x.align < -1 || DARK.includes(x.kind) ? 5 : 0.7],
				['gone', 2]
			];
		case 'artifact':
			return [
				['hidden', 3],
				['gone', 1]
			];
	}
}
function draw(x: Relic, rnd: () => number): string {
	const list = odds(x);
	let n = rnd() * list.reduce((a, [, w]) => a + w, 0);
	return (list.find(([, w]) => (n -= w) < 0) ?? list[0])[0];
}
/** A hidden artifact has travelled a little before it was forgotten. */
function hide(m: WorldMap, x: Relic, rnd: () => number): number {
	const land = m.terrain.flatMap((t, h) => (!has(t, 'water') && !has(t, 'impassable') ? [h] : []));
	const near = land.filter((h) => distance(m, h, x.from) <= 7);
	return near.length ? pick(near, rnd) : land.length ? pick(land, rnd) : x.from;
}

/** Rolls the fate of one thing, or of everything. */
export function reroll(b: Before, lang: Lang, rnd: () => number, only?: string): Before {
	const things = { ...b.things };
	const list = only ? [things[only]] : Object.values(things);
	const used = new Set(
		Object.values(things).flatMap((x) => [x.name.toLowerCase(), ...(only ? [x.now.toLowerCase()] : [])])
	);
	for (const x of list) {
		const now = wear(x.name, lang, rnd, used);
		used.add(now.toLowerCase());
		things[x.id] = { ...x, now, fate: draw(x, rnd), hex: x.t === 'artifact' ? hide(b.land!, x, rnd) : x.from };
	}
	// A world without any descendants would hardly be a later one.
	const folk = Object.values(things).filter((x) => x.t === 'race' && !x.lost);
	if (!only && folk.length && !folk.some((x) => x.fate === 'lives')) {
		const x = pick(folk, rnd);
		things[x.id] = { ...x, fate: 'lives' };
	}
	return { ...b, things };
}

/** The signs on the map: old towns, ruins, shrines, lairs and rumours. */
export function signs(m: WorldMap, b: Before): WorldMap['places'] {
	const places = Object.fromEntries(Object.entries(m.places).filter(([id]) => id[0] !== 'k'));
	const taken = new Set(Object.values(places).flatMap((p) => (p.region ? [] : p.hexes)));
	for (const x of Object.values(b.things)) {
		const kind = SIGN[x.fate];
		if (!kind) continue;
		// Two signs in one hex would cover each other.
		const wet = has(m.terrain[x.hex], 'water');
		const free = (h: number) => !taken.has(h) && has(m.terrain[h], 'water') === wet;
		const hex = area(m, x.hex, HAUNT).find(free) ?? x.hex;
		taken.add(hex);
		places[x.id] = { id: x.id, name: x.now, kind, hexes: [hex], by: null, region: false };
	}
	return places;
}
/** The map of the new world as the group sees it before it begins. */
export function later(b: Before): WorldMap {
	const towns = new Set(Object.values(b.things).flatMap((x) => (x.t === 'city' ? [x.from] : [])));
	const m = weather(b.land!, b.wear, b.seed, towns);
	return { ...m, places: signs(m, b) };
}

/** Reads what a world file or another world says was there. Nothing in it is trusted. */
export function readThings(list: unknown, n: number, text: (v: unknown, max: number) => string): Before['things'] {
	const out: Before['things'] = {};
	const int = (v: unknown, min: number, max: number) =>
		Number.isInteger(v) ? Math.min(max, Math.max(min, v as number)) : 0;
	for (const x of (Array.isArray(list) ? list : []).slice(0, MAX_RELICS) as any[]) {
		if (!x || !Object.hasOwn(BECAME, x.t ?? '')) continue;
		const name = text(x.name, 60).replace(/\s+/g, ' ');
		if (!name || !Number.isInteger(x.hex) || x.hex < 0 || x.hex >= n) continue;
		const t = x.t as RelicKind;
		const kinds: Record<RelicKind, readonly string[]> = {
			race: [...C.kinds, 'custom'],
			city: [''],
			order: C.orderKinds,
			avatar: C.forms,
			artifact: C.artifactKinds
		};
		const custom = t === 'race' && x.kind === 'custom' ? text(x.custom, 40) : '';
		if (t === 'race' && (!kinds.race.includes(x.kind) || (x.kind === 'custom' && !custom))) continue;
		const id = `k${Object.keys(out).length}`;
		out[id] = {
			id,
			t,
			name,
			now: name,
			fate: 'gone',
			kind: kinds[t].includes(x.kind) ? x.kind : kinds[t][0] && 'other',
			custom,
			style: /^[a-z]{1,20}$/.test(x.style ?? '') ? x.style : 'world',
			of: text(x.of, 60),
			from: x.hex,
			hex: x.hex,
			level: int(x.level, 0, 9),
			align: int(x.align, -99, 99),
			lost: x.lost === true,
			...(t === 'artifact' ? { bonus: x.bonus === -1 ? -1 : 1, when: condition(x.when) } : {})
		} as Relic;
	}
	return out;
}
function condition(w: any): Condition {
	const lists: Record<string, readonly string[]> = {
		form: C.forms,
		calling: C.callings,
		terrain: C.terrains,
		climate: C.climates
	};
	if (['attack', 'defence', 'lead'].includes(w?.on)) return { on: w.on };
	if (Object.hasOwn(lists, w?.on ?? '') && lists[w.on].includes(w.is)) return { on: w.on, is: w.is } as Condition;
	return { on: 'always' };
}

/* In play. */

/** The land is settled now, and the hidden things have their hiding places. */
export function begin(tx: Tx) {
	const b = tx.s.before;
	if (!b) return;
	const m = tx.s.map!;
	for (const x of Object.values(b.things)) {
		if (x.fate !== 'hidden') continue;
		// Around the rumour that everyone sees, which may have made room for another sign.
		const near = area(m, m.places[x.id]?.hexes[0] ?? x.hex, HAUNT);
		const land = near.filter((h) => !has(m.terrain[h], 'water') && !has(m.terrain[h], 'impassable'));
		tx.set(`before.things.${x.id}.sites`, land.length ? land : near);
	}
	tx.set('before.land', null);
	tx.log('legacy', { name: b.name }, { seat: null });
}

/** Peoples of the time before whose descendants nobody has taken up yet. */
export const heirs = (s: Game): Relic[] =>
	Object.values(s.before?.things ?? {}).filter((x) => x.t === 'race' && x.fate === 'lives' && !x.taken);
export function heir(s: Game, a: Action): Relic | undefined {
	return typeof a.from === 'string' ? heirs(s).find((x) => x.id === a.from) : undefined;
}
/** What the time before has left in a hex. */
export const relicAt = (s: Game, hex: number): Relic[] =>
	Object.values(s.map?.places ?? {}).flatMap((p) => {
		const x = !p.region && p.hexes[0] === hex ? s.before?.things[p.id] : undefined;
		return x ? [x] : [];
	});

/** Whoever comes within a hex of a hidden artifact finds it. Where it lies, only the server knows. */
export function seek(tx: Tx, seat: SeatId, hex: number, holder: { t: 'avatar' | 'city'; id: string; name: string }) {
	const { s } = tx;
	for (const x of Object.values(s.before?.things ?? {})) {
		if (x.fate !== 'hidden' || x.taken || !x.sites) continue;
		const here = x.sites.filter((h) => !x.sought?.includes(h) && distance(s.map!, h, hex) <= 1);
		// A preview in the browser knows nothing of it.
		if (!here.length || !tx.ctx.hidden) continue;
		// What has been searched cannot be unsearched by taking the step back.
		tx.random();
		const spot = x.sites[tx.hidden.order(`hoard:${x.id}`, x.sites.length)[0]];
		if (!here.includes(spot)) {
			tx.set(`before.things.${x.id}.sought`, [...(x.sought ?? []), ...here]);
			tx.log('relicSought', { name: x.name, who: holder.name, hex });
			continue;
		}
		const id = tx.id('x');
		tx.set(`artifacts.${id}`, {
			id,
			name: x.name,
			desc: '',
			gone: false,
			since: s.round,
			kind: x.kind,
			by: seat,
			bonus: x.bonus ?? 1,
			when: x.when ?? { on: 'always' },
			place: { t: holder.t, id: holder.id },
			equipped: false,
			history: [{ round: s.round, text: 'found', who: holder.name }]
		});
		tx.set(`before.things.${x.id}.taken`, id);
		tx.remove(`map.places.${x.id}`);
		tx.log('relicFound', { name: x.name, who: holder.name, hex, ref: { t: 'artifact', id } });
	}
}
