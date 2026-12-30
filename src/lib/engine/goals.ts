import { has, type Climate, type Terrain } from './catalog.ts';
import { contrast, hiddenPlace, isEvent } from './gods.ts';
import { distance, neighbours, zone } from './hex.ts';
import { alive } from './query.ts';
import type { Tx } from './tx.ts';
import type { Act, Game, SeatId, Suit } from './types.ts';

/** Bonus objectives (docs/table-rules.md). A card is its suit and rank, for example "h10"; texts: goal_<age>_<card>. */

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const cards = (suit: Suit, list: number[]) => Object.fromEntries(RANKS.map((r, i) => [suit + r, list[i]]));
/** Power for each card, by age. */
export const VALUE: Record<string, number>[] = [
	{
		...cards('h', [4, 3, 2, 3, 2, 4, 3, 3, 3, 2, 2, 2, 3]),
		...cards('s', [4, 3, 2, 3, 3, 2, 3, 4, 3, 2, 3, 6, 3])
	},
	{
		...cards('h', [3, 3, 2, 2, 3, 3, 2, 4, 4, 4, 3, 3, 5]),
		...cards('s', [3, 3, 3, 4, 4, 5, 4, 3, 2, 5, 4, 5, 2])
	},
	{
		...cards('h', [4, 2, 3, 5, 2, 2, 2, 2, 2, 6, 2, 2, 2]),
		...cards('s', [3, 5, 2, 4, 4, 6, 3, 3, 6, 5, 3, 3, 4])
	}
];

/** The turn as the objectives see it: the world now, how the land was when the turn began, and the player's own acts. */
class Turn {
	s: Game;
	me: SeatId;
	acts: Act[];
	private old = new Map<number, [Terrain, Climate, SeatId | null]>();
	constructor(s: Game, me: SeatId) {
		this.s = s;
		this.me = me;
		this.acts = s.acts.filter((a) => a.seat === me);
		for (const a of [...this.acts].reverse())
			for (const [h, x] of Object.entries(a.was ?? {})) this.old.set(Number(h), x);
	}
	get map() {
		return this.s.map!;
	}
	was(h: number): [Terrain, Climate, SeatId | null] {
		return this.old.get(h) ?? [this.map.terrain[h], this.map.climate[h], this.map.shaped[h]];
	}
	hexes(a: Act): number[] {
		return a.was ? Object.keys(a.was).map(Number) : (a.d.hexes ?? (a.d.hex === undefined ? [] : [a.d.hex]));
	}
	/** Land that another player had shaped before this turn. */
	theirs(h: number): boolean {
		const by = this.was(h)[2];
		return !!by && by !== this.me;
	}
	foreign(ref: { t: string; id: string } | undefined, kinds = ['race', 'city']): boolean {
		return !!ref && kinds.includes(ref.t) && !this.mine(ref) && this.by(ref).length > 0;
	}
	by(ref: { t: string; id: string }): SeatId[] {
		const s = this.s as any;
		const x =
			s[{ race: 'races', city: 'cities', order: 'orders', avatar: 'avatars', army: 'armies' }[ref.t] ?? '']?.[ref.id];
		return x ? (x.creators ?? [x.by]) : [];
	}
	mine(ref: { t: string; id: string } | undefined): boolean {
		return !!ref && this.by(ref).includes(this.me);
	}
	near(h: number, ok: (n: number) => boolean): boolean {
		return neighbours(this.map, h).some(ok);
	}
	/** All connected areas whose hexes pass the test. */
	zones(ok: (h: number) => boolean): number[][] {
		const seen = new Set<number>();
		const out: number[][] = [];
		for (let h = 0; h < this.map.terrain.length; h++) {
			if (seen.has(h) || !ok(h)) continue;
			const z = zone(this.map, h, ok);
			for (const x of z) seen.add(x);
			out.push(z);
		}
		return out;
	}
	/** Is one of the player's areas larger than every other? A tie does not count. */
	largest(a: Act, ok: (h: number) => boolean, size: (z: number[]) => number = (z) => z.length): boolean {
		const own = new Set(this.hexes(a));
		const all = this.zones(ok);
		const best = all.filter((z) => z.some((h) => own.has(h))).map(size);
		const rest = all.filter((z) => !z.some((h) => own.has(h))).map(size);
		return best.length > 0 && Math.max(...best) > Math.max(0, ...rest);
	}
	/** Islands that rose from the sea in this turn. */
	islands(): number[][] {
		const land = (h: number) => !has(this.map.terrain[h], 'water');
		const start = [...this.old.keys()].filter((h) => land(h) && has(this.was(h)[0], 'water'));
		const seen = new Set<number>();
		return start.flatMap((h) => {
			if (seen.has(h)) return [];
			const z = zone(this.map, h, land);
			for (const x of z) seen.add(x);
			return z.every((x) => has(this.was(x)[0], 'water')) ? [z] : [];
		});
	}
}
const span = (t: Turn) => (z: number[]) => {
	let most = 1;
	for (let i = 0; i < z.length; i++)
		for (let j = i + 1; j < z.length; j++) most = Math.max(most, distance(t.map, z[i], z[j]) + 1);
	return most;
};
const RANGE: Terrain[] = ['mountains', 'peaks'];
const EXTREME: Climate[] = ['heat', 'drought', 'frost', 'snow', 'storm'];
const DEEDS = ['raceDeed', 'cityDeed', 'orderDeed', 'avatarDeed', 'event'];

type Test = (a: Act, t: Turn) => boolean;
const is =
	(...types: string[]): Test =>
	(a) =>
		types.includes(a.type);
const both =
	(...tests: Test[]): Test =>
	(a, t) =>
		tests.every((x) => x(a, t));
const either =
	(...tests: Test[]): Test =>
	(a, t) =>
		tests.some((x) => x(a, t));
const some =
	(ok: (h: number, t: Turn, a: Act) => boolean): Test =>
	(a, t) =>
		t.hexes(a).some((h) => ok(h, t, a));
const event: Test = (a) => isEvent(a.type, a.d);
const built =
	(...kinds: string[]): Test =>
	(a) =>
		a.type === 'build' && kinds.includes(a.d.building);
const raised: Test = (a) => a.type === 'land' && !has(a.d.terrain, 'water');

/** Recognised by the app itself. */
const auto: Record<string, Test>[] = [
	{
		h2: both(
			(a) => a.type === 'land' && a.d.terrain === 'lake',
			(a, t) => t.largest(a, (h) => t.map.terrain[h] === 'lake')
		),
		h3: (a, t) => {
			const k = a.type === 'land' ? 0 : a.type === 'climate' ? 1 : null;
			const now = a.d.terrain ?? a.d.climate;
			return k !== null && !t.map.terrain.some((_, h) => t.was(h)[k] === now);
		},
		h5: is('landmark'),
		// The ground the world started with is nobody's work and does not count.
		h7: both(
			(a, t) => raised(a, t) && a.d.terrain !== t.s.lands.terrain,
			(a, t) => t.largest(a, (h) => t.map.terrain[h] !== t.s.lands.terrain && t.map.terrain[h] === a.d.terrain)
		),
		h8: (a, t) => {
			if (a.type !== 'river') return false;
			const rivers = Object.values(t.map.rivers).sort((x, y) => y.hexes.length - x.hexes.length);
			return rivers[0]?.hexes.includes(a.d.hex) && rivers[0].hexes.length > (rivers[1]?.hexes.length ?? 0);
		},
		h9: both(
			(a) => a.type === 'land' && RANGE.includes(a.d.terrain),
			(a, t) => t.largest(a, (h) => RANGE.includes(t.map.terrain[h]), span(t))
		),
		h10: (a) => hiddenPlace(a.type, a.d),
		hQ: both(
			(a) => a.type === 'climate' && EXTREME.includes(a.d.climate),
			some((h, t) => has(t.map.terrain[h], 'barren') || has(t.map.terrain[h], 'impassable'))
		),
		s2: both(
			is('land'),
			some((h, t) => t.theirs(h))
		),
		s3: both(
			is('land'),
			some((h, t, a) => t.near(h, (n) => t.was(n)[0] === a.d.terrain && t.theirs(n)))
		),
		s6: both(
			is('climate'),
			some((h, t) => t.theirs(h))
		),
		sJ: (a, t) =>
			a.type === 'river' &&
			!a.d.longer &&
			t.theirs(a.d.hex) &&
			[...RANGE, 'hills', 'lake'].includes(t.map.terrain[a.d.hex]),
		sQ: (a, t) =>
			a.type === 'catastrophe' &&
			(Object.values(a.was ?? {}).some((x) => x[2] === t.me) || (a.d.hits ?? []).some((x: any) => t.mine(x))),
		sK: (a, t) => {
			if (a.type !== 'land') return false;
			const own = new Set(t.hexes(a));
			const coast = t.map.terrain.flatMap((x, h) =>
				!has(x, 'water') && t.theirs(h) && t.near(h, (n) => has(t.map.terrain[n], 'water')) ? [h] : []
			);
			return t
				.islands()
				.some((z) => z.some((h) => own.has(h)) && z.some((h) => coast.some((c) => distance(t.map, c, h) <= 3)));
		}
	},
	{
		hA: is('race', 'subrace'),
		h2: (a, t) => {
			if (a.type !== 'city') return false;
			const far = Math.max(4, Math.round((t.map.w + t.map.h) / 10));
			return alive(t.s.cities).every((c) => c.hex === a.d.hex || distance(t.map, c.hex, a.d.hex) >= far);
		},
		h5: is('advance'),
		h6: both(
			is('settle', 'race', 'subrace'),
			some((h, t, a) => {
				const own = new Set(t.hexes(a));
				return !t.map.owner.some((o, i) => o && !own.has(i) && t.map.terrain[i] === t.map.terrain[h]);
			})
		),
		h7: (a) => a.type === 'align' && ['race', 'city'].includes(a.d.ref?.t),
		h8: is('avatar'),
		hJ: is('artifact'),
		hQ: built('wonder'),
		hK: event,
		sA: (a, t) => {
			const parent = a.type === 'subrace' ? t.s.races[t.s.races[a.d.ref.id]?.parent ?? ''] : undefined;
			return !!parent && !parent.creators.includes(t.me);
		},
		s6: (a, t) =>
			(event(a, t) && t.foreign(a.d.ref)) ||
			(a.type === 'catastrophe' &&
				((a.d.hits ?? []).some((x: any) => t.foreign(x) && x.how !== 'erase') ||
					(a.d.hexes as number[]).some((h) => {
						const race = t.map.owner[h];
						return !!race && t.foreign({ t: 'race', id: race });
					}))),
		s7: (a, t) => a.type === 'advance' && t.foreign(a.d.ref),
		s8: both(
			is('settle', 'city'),
			some((h, t) => t.theirs(h))
		),
		sJ: (a, t) => a.type === 'city' && t.s.struck.includes(a.d.hex)
	},
	{
		h2: built('wonder', 'tower', 'academy', 'temple'),
		h3: is('order'),
		h4: is('avatar'),
		h7: (a, t) => a.type === 'align' && ['race', 'city'].includes(a.d.ref?.t) && t.mine(a.d.ref),
		hJ: is('army'),
		// Without city sizes a new building is how a city grows.
		hQ: (a, t) =>
			a.type === 'grow' ||
			(a.type === 'eventSize' && a.d.dir > 0) ||
			(a.type === 'build' && !t.s.settings.rules.citySize),
		sA: (a, t) =>
			(a.type === 'war' || a.type === 'alliance') &&
			(t.foreign(a.d.ref) || (!!a.d.to && t.foreign({ t: 'race', id: a.d.to }))),
		s2: (a, t) => a.do === 'commandOrder' && !!a.order && !t.mine({ t: 'order', id: a.order }),
		s5: (a, t) => {
			if (a.type !== 'alliance') return false;
			const seen = new Set<string>([a.d.ref.id]);
			for (const id of seen)
				for (const [other, x] of Object.entries(t.s.races[id]?.relations ?? {})) if (x === 'alliance') seen.add(other);
			return seen.size >= 3;
		},
		s6: (a, t) =>
			a.type === 'catastrophe' &&
			((a.d.hexes as number[]).some((h) => !!t.map.owner[h]) || (a.d.hits ?? []).some((x: any) => x.t !== 'army')),
		s7: (a) => a.type === 'peace' && a.d.before === 'war',
		s8: (a, t) => ['align', 'eventAlign'].includes(a.type) && t.foreign(a.d.ref) && a.last === 0 - a.d.dir
	}
];

/** Here the app only knows that the action could fit. What it means is for the players to say. */
const confirm: Record<string, Test>[] = [
	{
		h4: both(
			raised,
			some((h, t) => t.near(h, (n) => has(t.map.terrain[n], 'water')))
		),
		hJ: (a) => a.type === 'land' && [...RANGE, 'volcano'].includes(a.d.terrain),
		hK: both(
			(a) => a.type === 'land' && ![...RANGE, 'volcano'].includes(a.d.terrain),
			some((h, t) => neighbours(t.map, h).filter((n) => RANGE.includes(t.map.terrain[n])).length >= 2)
		),
		sA: raised,
		s4: is('land', 'river'),
		s5: is('land', 'landmark', 'river'),
		s7: is('landmark', 'land'),
		s8: both(is('land', 'landmark'), (_, t) => t.s.struck.length > 0),
		s9: both(
			is('landmark'),
			some((h, t) => t.theirs(h) || t.near(h, (n) => t.theirs(n)))
		),
		s10: is('landmark', 'land')
	},
	{
		h3: is(...DEEDS),
		h4: is('raceDeed', 'cityDeed', 'event', 'build'),
		h9: is('order'),
		h10: is('race', 'subrace'),
		s2: is('raceDeed', 'cityDeed', 'event', 'settle', 'alliance', 'build'),
		s3: is('raceDeed', 'cityDeed', 'event', 'city', 'build'),
		s4: is('order'),
		s5: both(is('artifact'), (_, t) => Object.keys(t.s.artifacts).length > 1),
		s9: is(...DEEDS),
		s10: is('order'),
		sQ: is('avatar'),
		sK: is('orderDeed', 'avatarDeed')
	},
	{
		hA: (a, t) => a.type === 'advance' && t.mine(a.d.ref),
		h5: is(...DEEDS, 'orderMove'),
		h6: is('raceDeed', 'cityDeed', 'event'),
		h8: either(
			is('avatarDeed'),
			(a) => isEvent(a.type, a.d) && a.d.ref?.t === 'avatar',
			(a) => a.type === 'catastrophe' && (a.d.hits ?? []).some((x: any) => x.t === 'avatar')
		),
		h9: is('orderDeed', 'avatarDeed'),
		h10: event,
		hK: is('artifact'),
		s3: is('avatarDeed', 'challenge', 'duel'),
		s4: is(...DEEDS, 'advance'),
		s9: event,
		s10: (a) => a.paid >= 10,
		sJ: both(is('order'), (a, t) =>
			alive(t.s.orders).some((o) => o.id !== a.d.ref.id && o.race === t.s.orders[a.d.ref.id]?.race && o.by !== t.me)
		),
		sQ: is('cityDeed', 'raceDeed', 'build', 'artifact', 'event'),
		sK: is('artifact')
	}
];
/** Two of them need several actions of the same turn. */
const joint: Record<string, (t: Turn) => Act[]>[] = [
	{
		hA(t) {
			const all = t.islands();
			const pair = all
				.flatMap((a, i) => all.slice(i + 1).map((b) => [a, b]))
				.find(([a, b]) => a.some((x) => b.some((y) => distance(t.map, x, y) <= 4)));
			if (!pair) return [];
			const land = new Set(pair.flat());
			return t.acts.filter((a) => a.type === 'land' && t.hexes(a).some((h) => land.has(h)));
		},
		h6(t) {
			const acts = t.acts.filter((a) => a.type === 'land' || a.type === 'climate');
			const own = new Set(acts.flatMap((a) => t.hexes(a)));
			const hit = new Set<number>();
			for (const h of own)
				for (const n of neighbours(t.map, h)) if (own.has(n) && contrast(t.map, h, n)) hit.add(h).add(n);
			return acts.filter((a) => t.hexes(a).some((h) => hit.has(h)));
		}
	},
	{},
	{}
];

/** Does the app see by itself that a card is fulfilled, or does the player have to explain it? */
export const needsWord = (age: number, card: string): boolean => card in confirm[age];
export const goalCards = VALUE.map((v) => Object.keys(v));

export interface Match {
	card: string;
	power: number;
	/** The player says how, because the app cannot judge the meaning. */
	word: boolean;
	acts: number[];
}
/** Which open cards this turn's actions fulfil, and what each would bring. */
export function matches(s: Game, seat: SeatId): Match[] {
	const g = s.goals;
	if (!g || !s.map || !s.settings.rules.goals) return [];
	const t = new Turn(s, seat);
	if (!t.acts.length) return [];
	return g.row.flatMap((card) => {
		const test = auto[g.age][card] ?? confirm[g.age][card];
		const fit =
			joint[g.age][card]?.(t) ??
			t.acts
				.filter((a) => test(a, t))
				.sort((a, b) => b.paid - a.paid)
				.slice(0, 1);
		if (!fit.length) return [];
		const spent = fit.reduce((n, a) => n + a.paid, 0);
		return [
			{
				card,
				power: Math.max(2, Math.min(VALUE[g.age][card], spent)),
				word: needsWord(g.age, card),
				acts: fit.map((a) => a.cmd)
			}
		];
	});
}

/** The next card of a suit. The order of a pile is fixed and hidden, so undoing never shows other cards. */
function draw(tx: Tx, suit: Suit): string {
	const { age } = tx.s.goals!;
	let [round, at] = tx.s.goals!.pile[suit];
	for (;;) {
		if (at >= RANKS.length) [round, at] = [round + 1, 0];
		const card = suit + RANKS[tx.hidden.order(`goals:${age}:${suit}:${round}`, RANKS.length)[at++]];
		if (tx.s.goals!.row.includes(card)) continue;
		tx.set(`goals.pile.${suit}`, [round, at]);
		return card;
	}
}
/** The same for a group that plays on paper: any card can go, and the new one takes its place in the row. */
export function drawGoal(tx: Tx, card: string) {
	const next = draw(tx, card[0] as Suit);
	tx.set(
		'goals.row',
		tx.s.goals!.row.map((c) => (c === card ? next : c))
	);
	tx.log('goalNew', { card: next, age: tx.s.goals!.age }, { seat: null });
}
export function replace(tx: Tx, card: string): string {
	const next = draw(tx, card[0] as Suit);
	tx.set('goals.row', [...tx.s.goals!.row.filter((c) => c !== card), next]);
	return next;
}

/** At the start of a round: a new row for a new age, or a fresh card if nobody could use the old ones. */
export function layGoals(tx: Tx) {
	const s = tx.s;
	if (!s.settings.rules.goals) {
		if (s.goals) tx.set('goals', null);
		if (s.acts.length) tx.set('acts', []);
		return;
	}
	if (s.goals?.age === s.age) {
		if (!s.goals.any) {
			const out = s.goals.row[0];
			const card = replace(tx, out);
			tx.log('goalNew', { card, out, age: s.age }, { seat: null });
		}
		tx.set('goals.any', false);
		tx.set('goals.done', false);
		return;
	}
	tx.set('goals', { age: s.age, row: [], pile: { h: [0, 0], s: [0, 0] }, done: false, any: false, due: {} });
	const row: Suit[] = s.age === 0 ? ['h', 'h', 's'] : ['h', 's', 's'];
	for (const suit of row) tx.set('goals.row', [...tx.s.goals!.row, draw(tx, suit)]);
	tx.log('goals', { row: tx.s.goals!.row }, { seat: null });
}
