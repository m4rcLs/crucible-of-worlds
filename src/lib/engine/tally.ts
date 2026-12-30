import type { Climate, Terrain } from './catalog.ts';
import { alive, leaning, people } from './query.ts';
import { changedSettings, isSize, type CostKey } from './settings.ts';
import type { Game, GameEvent } from './types.ts';

/** What one world adds to the public numbers. Only counts, never names or texts. */

/** Sums over every world there ever was. They only grow. */
export const sums = [
	'years',
	'worlds',
	'rounds',
	'races',
	'cities',
	'avatars',
	'falls',
	'returns',
	'battles',
	'catastrophes',
	'power',
	'words'
] as const;
export type Sums = Record<(typeof sums)[number], number>;
export const noSums = (): Sums => Object.fromEntries(sums.map((k) => [k, 0])) as Sums;

type Counts<K extends string = string> = Partial<Record<K, number>>;
export interface Groups {
	terrain: Counts<Terrain>;
	climate: Counts<Climate>;
	/** Alignment of hexes and of everything that has one. */
	alignLand: Counts;
	alignRace: Counts;
	alignCity: Counts;
	alignAvatar: Counts;
	kind: Counts;
	/** Created on its own, or descended from another race. */
	race: Counts;
	/** Settlement, town, city or ruin. */
	city: Counts;
	/** alive, returned or fallen. */
	avatar: Counts;
	form: Counts;
	calling: Counts;
	/** Power spent in each age. */
	power0: Counts<CostKey>;
	power1: Counts<CostKey>;
	power2: Counts<CostKey>;
	/** Won by the attacker or the defender. */
	battle: Counts;
	relation: Counts;
	/** Worlds that play with an optional rule or a changed value. */
	rule: Counts;
	setting: Counts;
	/** Results of two dice at the start of a round. */
	dice: Counts;
	/** Marks of revealed gods and how often they were played, as "age_god". */
	god: Counts;
	godPlayed: Counts;
	goal: Counts;
}
export const groupKeys = [
	'terrain',
	'climate',
	'alignLand',
	'alignRace',
	'alignCity',
	'alignAvatar',
	'kind',
	'race',
	'city',
	'avatar',
	'form',
	'calling',
	'power0',
	'power1',
	'power2',
	'battle',
	'relation',
	'rule',
	'setting',
	'dice',
	'god',
	'godPlayed',
	'goal'
] as const satisfies (keyof Groups)[];

export const recordKeys = ['years', 'rounds', 'races', 'level', 'fights', 'blast'] as const;
export type Records = Record<(typeof recordKeys)[number], number>;

export interface Tally {
	sums: Sums;
	groups: Groups;
	records: Records;
	players: number;
	/** Ages begun, 1 to 3, or 4 for a finished world. */
	reach: number;
	/** Hours from the first round to the end, for a finished world. */
	hours: number | null;
}

const words = (text: unknown) => (typeof text === 'string' ? (text.match(/\S+/g)?.length ?? 0) : 0);

/** Counts a world. `events` are those that have not been taken back. Null for a world whose first age has not begun. */
export function tally(s: Game, events: GameEvent[]): Tally | null {
	if ((!s.map && !s.paper) || (s.phase !== 'playing' && s.phase !== 'finished')) return null;
	const g = Object.fromEntries(groupKeys.map((k) => [k, {}])) as unknown as Groups;
	const add = (group: keyof Groups, key: string | number, n = 1) => {
		const to = g[group] as Record<string, number>;
		to[key] = (to[key] ?? 0) + n;
	};
	const sum = noSums();
	const spent: Record<string, number> = {};
	const stories = new Map<number, number>();
	const fights: Record<number, number> = {};
	const returned = new Set<string>();
	let blast = 0;
	let began = 0;
	let ended = 0;
	for (const e of events) {
		for (const [path, value] of e.p) {
			const cost = path.match(/^seats\.([^.]+)\.spent\.(\w+)$/);
			if (cost) {
				const n = Number(value) - (spent[path] ?? 0);
				spent[path] = Number(value);
				add(`power${Math.min(2, Math.max(0, e.age))}` as 'power0', cost[2], n);
				sum.power += n;
			}
			const life = path.match(/^avatars\.([^.]+)\.alive$/);
			if (life && value === false) sum.falls++;
			if (life && value === true) {
				sum.returns++;
				returned.add(life[1]);
			}
		}
		const d = e.data;
		if (d.story) stories.set(e.seq, words(d.story));
		switch (e.type) {
			case 'start':
				began = e.at;
				break;
			case 'end':
				ended = e.at;
				break;
			case 'story':
				stories.set(d.of, words(d.text));
				break;
			case 'round':
				for (const { dice } of Object.values(d.rolls as Game['rolls'])) add('dice', dice[0] + dice[1]);
				break;
			case 'battle':
				if (d.paper) sum.battles++;
				if (d.hex >= 0) fights[d.hex] = (fights[d.hex] ?? 0) + 1;
				break;
			case 'outcome':
				sum.battles++;
				if (d.winner) add('battle', d.winner);
				break;
			case 'duel':
				sum.battles++;
				break;
			case 'catastrophe':
				sum.catastrophes++;
				blast = Math.max(blast, d.count ?? 0);
				break;
			case 'gods':
				for (const x of d.list as { god: number; marks: number }[]) {
					add('god', `${e.age}_${x.god}`, x.marks);
					add('godPlayed', `${e.age}_${x.god}`);
				}
				break;
			case 'goal':
				add('goal', `${d.age}_${d.card}`);
				break;
		}
	}
	for (const n of stories.values()) sum.words += n;

	const all = <T>(r: Record<string, T>) => Object.values(r);
	sum.worlds = 1;
	sum.years = s.year;
	sum.rounds = s.round;
	sum.races = all(s.races).length;
	sum.cities = all(s.cities).length;
	sum.avatars = all(s.avatars).length;
	for (const x of [s.races, s.cities, s.orders, s.armies, s.avatars, s.artifacts].flatMap((r) =>
		all(r as Record<string, { desc: string }>)
	))
		sum.words += words(x.desc);

	for (const x of s.map?.terrain ?? []) add('terrain', x);
	for (const x of s.map?.climate ?? []) add('climate', x);
	for (const x of s.map?.align ?? []) add('alignLand', leaning(x));
	for (const r of alive(s.races)) {
		add('kind', r.kind);
		add('race', r.parent ? 'sub' : 'first');
		add('alignRace', leaning(r.align));
		for (const [other, x] of Object.entries(r.relations))
			if (x && r.id < other && s.races[other] && !s.races[other].gone) add('relation', x);
	}
	for (const c of alive(s.cities)) {
		add('city', c.level);
		if (c.level) add('alignCity', leaning(c.align));
	}
	for (const v of alive(s.avatars)) {
		add('avatar', !v.alive ? 'fallen' : returned.has(v.id) ? 'returned' : 'alive');
		// On paper nobody has to say what an avatar looks like.
		if (v.form) add('form', v.form);
		if (v.calling) add('calling', v.calling);
		if (v.alive) add('alignAvatar', leaning(v.align));
	}
	for (const [k, on] of Object.entries(s.settings.rules)) if (on) add('rule', k);
	// The size of the map is a choice of every world, and the names follow from whether there is a game master.
	const changed = changedSettings(s.settings)
		.filter((c) => !isSize(c.path))
		.map((c) => c.path.split('.'))
		.filter(([group]) => !['rules', 'names'].includes(group));
	for (const k of new Set(changed.map(([group, key]) => `${group}.${key}`))) add('setting', k);

	return {
		sums: sum,
		groups: g,
		records: {
			years: s.year,
			rounds: s.round,
			races: alive(s.races).length,
			level: s.settings.rules.avatars ? Math.max(0, ...all(s.avatars).map((v) => v.level)) : 0,
			fights: Math.max(0, ...Object.values(fights)),
			blast
		},
		players: people(s).filter((p) => p.inGame).length,
		reach: s.phase === 'finished' ? 4 : s.age + 1,
		hours: s.phase === 'finished' && ended ? (ended - began) / 3_600_000 : null
	};
}

/** Lower ends of the steps in which worlds are grouped. */
export const steps = {
	rounds: [1, 6, 11, 16, 21, 31],
	years: [0, 1000, 2500, 5000, 10_000],
	/** Hours: an evening, a week, a month, longer. */
	pace: [0, 12, 168, 720],
	players: [1, 2, 3, 4, 5, 6]
} as const;
export type Step = keyof typeof steps;

export interface Numbers {
	at: number;
	sums: Sums;
	/** Worlds that exist now, and how many of them saw something happen lately. */
	worlds: number;
	week: number;
	month: number;
	groups: Groups;
	/** Worlds per step. */
	spread: Record<Step, number[]>;
	/** Worlds that began the first, second and third age, and those that ended. */
	reach: number[];
	records: Records;
}

const step = (k: Step, n: number) =>
	Math.max(
		0,
		steps[k].findLastIndex((from) => n >= from)
	);

/** Puts all worlds together. */
export function combine(list: { tally: Tally; active: number }[], total: Sums, now: number): Numbers {
	const groups = Object.fromEntries(groupKeys.map((k) => [k, {}])) as unknown as Groups;
	const spread = Object.fromEntries(Object.entries(steps).map(([k, x]) => [k, x.map(() => 0)])) as Numbers['spread'];
	const reach = [0, 0, 0, 0];
	const records = Object.fromEntries(recordKeys.map((k) => [k, 0])) as Records;
	for (const { tally: w } of list) {
		for (const k of groupKeys) {
			const to = groups[k] as Record<string, number>;
			for (const [x, n = 0] of Object.entries(w.groups[k] ?? {})) to[x] = (to[x] ?? 0) + n;
		}
		for (const k of recordKeys) records[k] = Math.max(records[k], w.records[k]);
		spread.rounds[step('rounds', w.sums.rounds)]++;
		spread.years[step('years', w.sums.years)]++;
		spread.players[step('players', w.players)]++;
		if (w.hours !== null) spread.pace[step('pace', w.hours)]++;
		for (let i = 0; i < w.reach; i++) reach[i]++;
	}
	const since = (days: number) => list.filter((x) => x.active >= now - days * 86_400_000).length;
	return {
		at: now,
		sums: total,
		worlds: list.length,
		week: since(7),
		month: since(30),
		groups,
		spread,
		reach,
		records
	};
}
