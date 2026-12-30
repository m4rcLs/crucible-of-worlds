import { directors, harshness, type DirectorKind, type Harshness } from './catalog.ts';

/** Rulebook values are the defaults. Every value can be changed before the start (D-06). */

export const COSTS = {
	shapeLand: [3, 5, 8],
	shapeClimate: [2, 4, 6],
	createRace: [22, 6, 15],
	createSubrace: [12, 4, 10],
	commandRace: [8, 4, 3],
	commandCity: [6, 4, 2],
	advanceRace: [10, 5, 6],
	advanceCity: [8, 4, 5],
	purifyRace: [5, 3, 4],
	corruptRace: [4, 3, 3],
	purifyCity: [4, 3, 3],
	corruptCity: [3, 2, 2],
	purifyLand: [4, 3, 3],
	corruptLand: [3, 2, 2],
	event: [10, 7, 9],
	createOrder: [8, 6, 4],
	commandOrder: [4, 3, 2],
	createAvatar: [10, 7, 8],
	commandAvatar: [2, 1, 1],
	resurrect: [5, 5, 5],
	catastrophe: [10, 10, 10]
} as const;
export type CostKey = keyof typeof COSTS;
export const costKeys = Object.keys(COSTS) as CostKey[];

export const optionalRules = [
	'fertile',
	'hardMarch',
	'homeGround',
	'cover',
	'harshClimate',
	'fog',
	'tainted',
	'clash',
	'spread'
] as const;
/** Additions of our own, not from the rulebook (docs/table-rules.md). */
export const houseRules = ['gods', 'goals', 'orders', 'firstCity', 'wholePeople'] as const;
export type HouseRule = (typeof houseRules)[number];
export type OptionalRule = (typeof optionalRules)[number];

export interface Settings {
	/** With auto, width and height follow the number of players until the world begins. */
	map: { w: number; h: number; auto: boolean; area: number; larger: boolean; factor: number };
	ages: { min: number[]; free: number[]; years: number[] };
	power: { start: number; low: number; lowMax: number; save: number };
	/** Together means that everyone plays at once. It cannot change after the beginning. */
	turns: { gmFirst: boolean; timer: number; late: boolean; together: boolean; npc: Harshness; director: DirectorKind };
	costs: Record<CostKey, number[]>;
	extra: {
		religious: number;
		order: number;
		avatar: number;
		markup: number;
		monstrous: number;
		titanic: number;
		hurry: number;
		resurrectLevel: number;
		/** What a people from the time before costs less. Older worlds do not have it. */
		heir?: number;
	};
	limits: {
		alignOnce: boolean;
		armies: number;
		deeds: number;
		avatarRace: boolean;
		attackMin: number;
		/** Entries per player in the palette. 0 is no limit. Worlds from before this rule do not have it. */
		palette?: number;
	};
	need: { race: boolean; city: boolean; subrace: number; march: number };
	durations: Record<CostKey | 'attack', number>;
	battle: { defenderTies: boolean; tired: number; maxBonus: number; rounds: number };
	rules: Record<OptionalRule | HouseRule | 'citySize' | 'avatars', boolean>;
	races: { custom: boolean };
	names: { style: string; others: 'auto' | 'on' | 'off' };
}

export function defaults(): Settings {
	return {
		// Old worlds are replayed from these values. New ones turn auto on when their first player joins.
		map: { w: 45, h: 30, auto: false, area: 3, larger: true, factor: 2 },
		ages: { min: [5, 5, 5], free: [10, 10, 10], years: [500, 100, 5] },
		power: { start: 0, low: 5, lowMax: 3, save: 0 },
		turns: { gmFirst: false, timer: 0, late: true, together: false, npc: 'normal', director: 'off' },
		costs: Object.fromEntries(costKeys.map((k) => [k, [...COSTS[k]]])) as unknown as Settings['costs'],
		extra: {
			religious: 10,
			order: 5,
			avatar: 10,
			markup: 50,
			monstrous: 3,
			titanic: 8,
			hurry: 3,
			resurrectLevel: 1,
			heir: 2
		},
		limits: { alignOnce: true, armies: 1, deeds: 1, avatarRace: true, attackMin: 1, palette: 3 },
		need: { race: true, city: true, subrace: 3, march: 0 },
		durations: Object.fromEntries(
			[...costKeys, 'attack'].map((k) => [k, k === 'attack' ? 1 : 0])
		) as Settings['durations'],
		battle: { defenderTies: true, tired: 1, maxBonus: 0, rounds: 6 },
		rules: Object.fromEntries(
			[...optionalRules, 'citySize', 'avatars', ...houseRules].map((k) => [k, false])
		) as Settings['rules'],
		races: { custom: false },
		names: { style: 'mixed', others: 'auto' }
	};
}

export const LIMITS: Record<string, [number, number]> = {
	'map.w': [10, 60],
	'map.h': [8, 40],
	'map.factor': [1, 10],
	'ages.years.0': [1, 100000],
	'ages.years.1': [1, 100000],
	'ages.years.2': [1, 100000],
	'turns.timer': [0, 720],
	'battle.rounds': [0, 6],
	'limits.palette': [0, 20],
	'ages.min.0': [1, 100],
	'ages.min.1': [1, 100],
	'ages.min.2': [1, 100],
	'ages.free.0': [1, 200],
	'ages.free.1': [1, 200],
	'ages.free.2': [1, 200]
};

/** Returns the value to store, or undefined if path or value make no sense. */
export function cleanSetting(path: string, value: unknown): string | number | boolean | undefined {
	let at: any = defaults();
	for (const part of path.split('.')) {
		if (at === null || typeof at !== 'object' || !Object.hasOwn(at, part)) return undefined;
		at = at[part];
	}
	if (path === 'map.area') return value === 1 || value === 3 || value === 7 ? value : undefined;
	if (path === 'names.others') return value === 'auto' || value === 'on' || value === 'off' ? value : undefined;
	if (path === 'turns.npc') return harshness.includes(value as Harshness) ? (value as Harshness) : undefined;
	if (path === 'turns.director') return directors.includes(value as DirectorKind) ? (value as DirectorKind) : undefined;
	if (typeof at === 'boolean') return typeof value === 'boolean' ? value : undefined;
	if (typeof at === 'number') {
		if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
		const [min, max] = LIMITS[path] ?? [0, path.startsWith('durations.') ? 10 : 500];
		return Math.min(max, Math.max(min, Math.round(value)));
	}
	if (typeof at === 'string') return typeof value === 'string' && /^[a-z]{1,20}$/.test(value) ? value : undefined;
	return undefined;
}

/** Size and shape are a choice of every world, not a changed rule. */
export const isSize = (path: string) => ['map.w', 'map.h', 'map.auto'].includes(path);

/** All paths that differ from the rulebook. */
export function changedSettings(s: Settings): { path: string; value: unknown; normal: unknown }[] {
	const out: { path: string; value: unknown; normal: unknown }[] = [];
	const walk = (a: any, b: any, path: string) => {
		for (const k of Object.keys(b)) {
			const p = path ? `${path}.${k}` : k;
			if (b[k] !== null && typeof b[k] === 'object') walk(a?.[k] ?? {}, b[k], p);
			else if (a?.[k] !== b[k] && a?.[k] !== undefined) out.push({ path: p, value: a[k], normal: b[k] });
		}
	};
	walk(s, defaults(), '');
	return out;
}

/** Battles with orders need cities of different sizes, because these decide how large an army is. */
export const linked = (s: Settings): Settings =>
	s.rules.orders && !s.rules.citySize ? { ...s, rules: { ...s.rules, citySize: true } } : s;

/** Reads settings from a file: unknown keys are dropped, missing ones keep the default. */
export function readSettings(input: unknown): Settings {
	const out = defaults();
	const walk = (from: any, to: any, path: string) => {
		if (from === null || typeof from !== 'object') return;
		for (const k of Object.keys(to)) {
			if (!Object.hasOwn(from, k)) continue;
			const p = path ? `${path}.${k}` : k;
			if (to[k] !== null && typeof to[k] === 'object') walk(from[k], to[k], p);
			else {
				const v = cleanSetting(p, from[k]);
				if (v !== undefined) to[k] = v;
			}
		}
	};
	walk(input, out, '');
	return linked(out);
}
