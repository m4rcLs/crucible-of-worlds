/**
 * Battles in which both sides give orders. Pure calculation without any knowledge of the world,
 * so the browser can try out orders and tests can run thousands of battles.
 */
import type { Advance } from './types.ts';

export const TROOPS = {
	light: { grade: 8, horse: false },
	archers: { grade: 8, horse: false },
	medium: { grade: 9, horse: false },
	heavy: { grade: 10, horse: false },
	polearms: { grade: 9, horse: false },
	lightRiders: { grade: 8, horse: true },
	riders: { grade: 9, horse: true },
	heavyRiders: { grade: 10, horse: true }
} as const;
export type Troop = keyof typeof TROOPS;
export const troopTypes = Object.keys(TROOPS) as Troop[];
export type Troops = Partial<Record<Troop, number>>;

/** What knowledge can bring to an army. */
export const drills = ['archers', 'polearms', 'medium', 'heavy', 'horses'] as const;
export type Drill = (typeof drills)[number];
/** Smallest group that fights on its own. */
export const LEAST = 4;

/** Highest share of an army in percent. Riders of all kinds count together. */
const SHARE: Record<Troop, number> = {
	light: 100,
	archers: 50,
	medium: 75,
	heavy: 40,
	polearms: 50,
	lightRiders: 40,
	riders: 40,
	heavyRiders: 40
};
export const share = (t: Troop) => SHARE[t];

/** Names are free, so well-known words decide unless the player has said what the knowledge is for. */
const WORDS: [Drill, RegExp][] = [
	['archers', /\b(cross|long)?bow|archer|hunt|fletch|bogen|bögen|jagd|jäger|schütze/i],
	['horses', /\bhors|\brid(e|ing)|caval|stable|stirrup|pferd|reit|kavall|steigbügel/i],
	['heavy', /steel|plate|armou?r|stahl|rüst|harnisch|panzer/i],
	['medium', /bronze|smith|iron|metal|forg|schmied|eisen|erzguss/i],
	[
		'polearms',
		/spear|pike|phalanx|formation|warfare|tactic|drill|halberd|speer|spieß|lanze|hellebard|taktik|kriegskunst/i
	]
];
export const guessDrill = (name: string): Drill | null => WORDS.find(([, w]) => w.test(name))?.[0] ?? null;

export function unlocked(advances: Advance[]): Troop[] {
	const known = new Set(advances.map((v) => v.drill ?? guessDrill(v.name)));
	const out: Troop[] = ['light'];
	for (const t of ['archers', 'medium', 'heavy', 'polearms'] as const) if (known.has(t)) out.push(t);
	if (known.has('horses')) {
		out.push('lightRiders');
		if (known.has('medium')) out.push('riders');
		if (known.has('heavy')) out.push('heavyRiders');
	}
	return out;
}

const horse = (t: Troop) => TROOPS[t].horse;
export const count = (x: Troops) => Object.values(x).reduce((n, v) => n + v, 0);

/** Why a division of the army is not possible, as a message code. */
export function badTroops(size: number, known: Troop[], x: Troops): string | null {
	const list = Object.entries(x) as [Troop, number][];
	if (list.some(([t, n]) => !known.includes(t) || !Number.isInteger(n) || n < LEAST)) return 'troopsLeast';
	if (count(x) !== size) return 'troopsSum';
	const riders = list.filter(([t]) => horse(t)).reduce((n, [, v]) => n + v, 0);
	if (list.some(([t, n]) => n > most(size, t)) || riders > most(size, 'riders')) return 'troopsShare';
	return null;
}
export const most = (size: number, t: Troop) => Math.floor((size * SHARE[t]) / 100);

/** A sensible mixture of everything a people knows. */
export function suggestTroops(size: number, known: Troop[]): Troops {
	const out: Troops = {};
	let left = size;
	const add = (t: Troop, part: number) => {
		if (!known.includes(t)) return;
		let n = Math.min(Math.max(LEAST, Math.round(size * part)), most(size, t), left);
		// Nobody may be left over in a group that is too small.
		if (left > n && left - n < LEAST) n = left - LEAST;
		if (n < LEAST) return;
		out[t] = n;
		left -= n;
	};
	add('heavy', 0.3);
	add((['heavyRiders', 'riders', 'lightRiders'] as const).find((t) => known.includes(t)) ?? 'riders', 0.25);
	add('archers', 0.25);
	add('polearms', 0.25);
	add('medium', 0.75);
	if (left) out.light = left;
	return out;
}

export type Side = 'a' | 'd';
export interface Unit {
	id: string;
	side: Side;
	army: string;
	type: Troop;
	/** Able to fight, and at the start of the battle. */
	n: number;
	full: number;
	/** "back" was pushed back and cannot attack in the next round. */
	state: 'ready' | 'back' | 'scattered' | 'out';
	how?: 'fled' | 'taken' | 'left' | 'fallen';
	hero: string | null;
	/** Has already been tested for heavy losses. */
	shaken: boolean;
}
export interface Field {
	round: number;
	max: number;
	/** Side that acts first. */
	first: Side;
	units: Unit[];
	/** Event with which each side gave its orders. 0 = none yet, -1 = nobody is there to give any. */
	given: Record<Side, number>;
	/** Wants to have the rest of the battle played at once. */
	quick: Record<Side, boolean>;
}
export interface Hero {
	id: string;
	name: string;
	level: number;
	/** Fights like this many troops. */
	dice: number;
	breath: boolean;
	fear: boolean;
}
export interface Ground {
	/** Nobody can charge, or only the attackers cannot. */
	rough: boolean;
	uphill: boolean;
	cover: boolean;
	wall: boolean;
	/** Fog and storm make shooting harder. */
	dim: boolean;
	/** Steadfastness that comes from the world: home, faith, leaders. */
	heart: Record<Side, number>;
	heroes: Record<string, Hero>;
	/** Bonuses in a duel, for "<attacking hero>:<defending hero>". */
	duels: Record<string, [number, number]>;
}

export const orderTypes = ['charge', 'hold', 'shoot', 'flank', 'guard', 'rally', 'withdraw'] as const;
export type OrderType = (typeof orderTypes)[number];
export const heroOrders = ['lead', 'strike', 'duel'] as const;
export type HeroOrder = (typeof heroOrders)[number];
export interface Order {
	do: OrderType;
	at?: string;
	hero?: HeroOrder;
	/** Whom the hero turns to: a unit, or the unit of another hero. */
	foe?: string;
}
export type Orders = Record<string, Order>;

export interface Line {
	u: string;
	side: Side;
	army: string;
	type: Troop;
	n: number;
	do: OrderType;
	at?: { army: string; type: Troop };
	rolled: number;
	hits: number;
	lost: number;
	/** Condition after the round. */
	end: 'ready' | 'back' | 'scattered' | 'fled' | 'taken' | 'left' | 'fallen';
	/** What else mattered. */
	note?: 'guarded' | 'caught' | 'missed' | 'rallied';
}
export interface HeroLine {
	side: Side;
	id: string;
	hero: string;
	do: 'strike' | 'duel';
	/** The unit, or the name of the other hero. */
	at: string | { army: string; type: Troop };
	foe?: string;
	hits?: number;
	won?: boolean;
	margin?: number;
	rolls?: [number[], number[]];
}
export interface Report {
	lines: Line[];
	heroes: HeroLine[];
	first: Side;
}

const foeOf = (s: Side): Side => (s === 'a' ? 'd' : 'a');
export const fights = (u: Unit) => u.state === 'ready' || u.state === 'back';
export const present = (u: Unit) => u.state !== 'out';
export const strength = (f: Field, side: Side) =>
	f.units.filter((u) => u.side === side && present(u)).reduce((n, u) => n + u.n, 0);

/** Orders a unit can be given right now. */
export function choices(f: Field, g: Ground, u: Unit): OrderType[] {
	if (u.state === 'out') return [];
	if (u.state === 'scattered') return ['rally', 'withdraw'];
	const out: OrderType[] = [];
	if (u.state === 'ready') {
		if (!g.rough && !(g.uphill && u.side === 'a')) out.push('charge');
		out.push('flank');
	}
	if (u.type === 'archers') out.push('shoot');
	out.push('hold');
	if (f.units.some((x) => x.side === u.side && x !== u && present(x))) out.push('guard');
	out.push('withdraw');
	return out;
}
export const needsTarget = (o: OrderType) => o === 'charge' || o === 'flank' || o === 'shoot' || o === 'guard';
export const targets = (f: Field, u: Unit, o: OrderType): Unit[] =>
	needsTarget(o) ? f.units.filter((x) => present(x) && x !== u && (x.side === u.side) === (o === 'guard')) : [];

/** Reads orders from outside. Whatever makes no sense becomes "hold". */
export function clean(f: Field, g: Ground, side: Side, raw: unknown): Orders {
	const out: Orders = {};
	const given = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
	for (const u of f.units) {
		if (u.side !== side || !present(u)) continue;
		const x = Object.hasOwn(given, u.id) ? given[u.id] : null;
		const can = choices(f, g, u);
		let o: Order = { do: can.includes('hold') ? 'hold' : 'rally' };
		if (x && can.includes(x.do)) {
			const list = targets(f, u, x.do);
			if (!needsTarget(x.do)) o = { do: x.do };
			else if (list.some((t) => t.id === x.at)) o = { do: x.do, at: x.at };
		}
		if (u.hero && fights(u) && (x?.hero === 'strike' || x?.hero === 'duel')) {
			const foe = f.units.find((t) => t.id === x.foe && t.side !== side && present(t));
			if (foe && (x.hero === 'strike' || foe.hero)) Object.assign(o, { hero: x.hero, foe: foe.id });
		}
		out[u.id] = o;
	}
	return out;
}

/** Orders for a side that nobody leads: stand, and shoot if possible. */
export function standing(f: Field, g: Ground, side: Side): Orders {
	const foes = f.units.filter((u) => u.side !== side && present(u));
	const raw: Orders = {};
	for (const u of f.units)
		if (u.side === side && u.type === 'archers' && foes.length) raw[u.id] = { do: 'shoot', at: foes[0].id };
	return clean(f, g, side, raw);
}

/** Orders as a reasonable player might give them. Also stands in for the unknown opponent in estimates. */
export function plan(f: Field, g: Ground, side: Side, random: () => number): Orders {
	const foes = f.units.filter((u) => u.side !== side && present(u));
	const own = f.units.filter((u) => u.side === side && present(u));
	const raw: Orders = {};
	const pick = <T>(l: T[]): T => l[Math.floor(random() * l.length)];
	for (const u of own) {
		if (!foes.length) break;
		const can = choices(f, g, u);
		const worth = (t: Unit) => {
			const edge = TROOPS[u.type].grade - TROOPS[t.type].grade;
			return (
				1 +
				(edge > 0 ? 1.5 : edge < 0 ? -0.6 : 0) +
				(t.state === 'scattered' ? 1.5 : 0) +
				(t.type === 'archers' ? 0.8 : 0)
			);
		};
		const best = [...foes].sort((x, y) => worth(y) * (0.5 + random()) - worth(x) * (0.5 + random()))[0];
		const weight: Record<OrderType, number> = {
			charge: u.type === 'polearms' ? 2 : horse(u.type) ? 6 : 4,
			flank: horse(u.type) ? 4 : side === 'a' && !can.includes('charge') ? 6 : 2,
			shoot: 14,
			hold: (side === 'd' ? (g.wall || g.uphill ? 12 : g.rough ? 1 : 3) : 1) + (u.type === 'polearms' ? 3 : 0),
			guard: own.some((x) => x.type === 'archers' && x !== u) ? 1.5 : 0.5,
			rally: 10,
			withdraw: 0
		};
		if (u.type === 'archers') weight.charge = weight.flank = weight.guard = 0.5;
		let left = random() * can.reduce((n, o) => n + weight[o], 0);
		const chosen = can.find((o) => (left -= weight[o]) <= 0) ?? can[0];
		const at =
			chosen === 'guard'
				? (own.find((x) => x !== u && x.type === 'archers') ?? pick(own.filter((x) => x !== u)))
				: best;
		raw[u.id] = { do: chosen, ...(at ? { at: at.id } : {}) };
		const hero = u.hero ? g.heroes[u.hero] : undefined;
		if (hero?.breath && random() < 0.6) Object.assign(raw[u.id], { hero: 'strike', foe: best.id });
	}
	return clean(f, g, side, raw);
}

/** Plays one round. Both sides' orders apply at the same moment. */
export function fight(f: Field, g: Ground, orders: Orders, d6: () => number): { field: Field; report: Report } {
	const units = f.units.map((u) => ({ ...u }));
	const by = new Map(units.map((u) => [u.id, u]));
	const here = units.filter(present);
	const start = new Map(here.map((u) => [u.id, u.n]));
	const ord = (u: Unit): Order => orders[u.id] ?? { do: u.state === 'scattered' ? 'rally' : 'hold' };
	const lines = new Map<string, Line>();
	for (const u of here) {
		const o = ord(u);
		const at = o.at ? by.get(o.at) : undefined;
		lines.set(u.id, {
			u: u.id,
			side: u.side,
			army: u.army,
			type: u.type,
			n: u.n,
			do: o.do,
			...(at ? { at: { army: at.army, type: at.type } } : {}),
			rolled: 0,
			hits: 0,
			lost: 0,
			end: 'ready'
		});
	}
	const heroes: HeroLine[] = [];
	const failed = new Set<string>();
	const broke: Record<Side, boolean> = { a: false, d: false };
	const roll = (n: number, from: number) => {
		let hits = 0;
		for (let i = 0; i < n; i++) if (d6() >= from) hits++;
		return hits;
	};
	const out = (u: Unit, how: NonNullable<Unit['how']>) => {
		u.state = 'out';
		u.how = how;
	};
	const strike = (t: Unit, hits: number) => {
		t.n = Math.max(0, t.n - hits);
		if (!t.n) out(t, 'fallen');
	};
	/** Does the unit hold together? */
	const morale = (u: Unit, bonus: number) => {
		if (!present(u) || failed.has(u.id)) return;
		const [x, y] = [d6(), d6()];
		const o = ord(u);
		const calm = bonus + g.heart[u.side] + (o.do === 'hold' || o.do === 'guard' ? 1 : 0) + (u.hero ? 1 : 0);
		if (x + y <= TROOPS[u.type].grade + calm) return;
		failed.add(u.id);
		broke[u.side] = true;
		const high = Math.max(x, y);
		if (u.state === 'scattered') out(u, 'fled');
		else if (high <= 2) out(u, 'taken');
		else u.state = high <= 4 ? 'scattered' : 'back';
	};

	// Contact: who meets whom. Whoever acts first can still get away or finish going round.
	interface Contact {
		x: Unit;
		y: Unit;
		flank: boolean;
	}
	const contacts: Contact[] = [];
	const guards = new Map(here.filter((u) => ord(u).do === 'guard').map((u) => [u.id, ord(u).at]));
	for (const x of here) {
		const o = ord(x);
		if (o.do !== 'charge' && o.do !== 'flank') continue;
		let y = by.get(o.at!)!;
		if (ord(y).do === 'withdraw' && y.side === f.first) {
			lines.get(x.id)!.note = 'missed';
			continue;
		}
		let flank = o.do === 'flank';
		const guard = [...guards].find(([id, at]) => at === y.id && by.get(id)!.side === y.side)?.[0];
		if (guard) {
			guards.delete(guard);
			y = by.get(guard)!;
			flank = false;
			lines.get(x.id)!.note = 'guarded';
		}
		contacts.push({ x, y, flank });
	}
	for (const c of contacts)
		if (c.flank && contacts.some((k) => k.y === c.x && !k.flank) && c.x.side !== f.first) {
			c.flank = false;
			lines.get(c.x.id)!.note = 'caught';
		}
	const foes = (u: Unit) =>
		new Set(contacts.flatMap((c) => (c.x === u ? [c.y] : c.y === u ? [c.x] : [])).filter(present)).size || 1;

	// Heroes.
	const away = new Set<string>();
	const fallen: Unit[] = [];
	for (const u of here) {
		const o = ord(u);
		const hero = u.hero ? g.heroes[u.hero] : undefined;
		if (!hero || !o.hero || o.hero === 'lead' || away.has(u.id)) continue;
		const t = by.get(o.foe!)!;
		if (o.hero === 'strike') {
			away.add(u.id);
			const hits = Math.min(t.n, roll(Math.ceil(hero.dice * (hero.breath ? 1.5 : 1)), 5));
			heroes.push({
				side: u.side,
				id: hero.id,
				hero: hero.name,
				do: 'strike',
				at: { army: t.army, type: t.type },
				hits
			});
			strike(t, hits);
			lines.get(t.id)!.lost += hits;
		} else if (t.hero && !away.has(t.id)) {
			const foe = g.heroes[t.hero];
			away.add(u.id);
			away.add(t.id);
			const [att, def] = u.side === 'a' ? [hero, foe] : [foe, hero];
			const mods = g.duels[`${att.id}:${def.id}`] ?? [0, 0];
			const [mine, theirs] = u.side === 'a' ? mods : [mods[1], mods[0]];
			const dice = [0, 1].map(() => [d6(), d6(), d6()]) as [number[], number[]];
			const sum = (d: number[]) => d.reduce((p, q) => p + q, 0);
			const diff = sum(dice[0]) + hero.level + mine - sum(dice[1]) - foe.level - theirs;
			heroes.push({
				side: u.side,
				id: hero.id,
				hero: hero.name,
				do: 'duel',
				at: foe.name,
				foe: foe.id,
				won: diff > 0,
				margin: Math.abs(diff),
				rolls: dice
			});
			const loser = diff > 0 ? t : u;
			loser.hero = null;
			fallen.push(loser);
		}
	}

	// Archers. Those who hold wait for whoever comes at them.
	const shots: [Unit, Unit, number][] = [];
	for (const u of here) {
		if (u.type !== 'archers' || !fights(u)) continue;
		const o = ord(u);
		const t = o.do === 'shoot' ? by.get(o.at!) : o.do === 'hold' ? contacts.find((c) => c.y === u)?.x : undefined;
		if (!t || !present(t)) continue;
		const n = Math.max(1, Math.ceil(u.n / (g.dim ? 4 : 2)));
		const from = { 8: 4, 9: 5, 10: 6 }[TROOPS[t.type].grade];
		let hits = roll(n, from);
		const still = ['hold', 'guard', 'shoot', 'rally'].includes(ord(t).do);
		if (still && (g.cover || (g.wall && t.side === 'd'))) hits = Math.floor(hits / 2);
		const line = lines.get(u.id)!;
		line.rolled += n;
		if (!line.at) line.at = { army: t.army, type: t.type };
		shots.push([u, t, hits]);
	}
	for (const [u, t, hits] of shots) {
		const real = Math.min(t.n, hits);
		strike(t, real);
		lines.get(u.id)!.hits += real;
		lines.get(t.id)!.lost += real;
	}

	// Close combat: first those who charge, then those who went round.
	const pairs = new Map<string, Contact[]>();
	for (const c of contacts) {
		const key = [c.x.id, c.y.id].sort().join('|');
		pairs.set(key, [...(pairs.get(key) ?? []), c]);
	}
	const melee = (list: Contact[]) => {
		const { x, y } = list[0];
		if (!present(x) || !present(y) || !x.n || !y.n) return;
		for (const u of [x, y]) {
			if (u.state !== 'scattered' || ord(u).do !== 'rally') continue;
			if (d6() === 6) {
				u.state = 'ready';
				lines.get(u.id)!.note = 'rallied';
			}
		}
		const blow = (me: Unit, foe: Unit) => {
			const o = ord(me);
			if (me.state === 'scattered' || o.do === 'withdraw') return { n: 0, hits: 0 };
			const mine = list.find((c) => c.x === me);
			const theirs = list.find((c) => c.x === foe);
			const charging = !!mine && o.do === 'charge';
			const firm = !mine && (o.do === 'hold' || o.do === 'guard');
			const foeFirm = !theirs && (ord(foe).do === 'hold' || ord(foe).do === 'guard');
			const [a, b] = [TROOPS[me.type], TROOPS[foe.type]];
			const behind = g.wall && foe.side === 'd' && foeFirm;
			let edge = a.grade > b.grade ? 1 : 0;
			if (mine?.flank && !behind) edge++;
			if (firm && !(theirs?.flank && !(g.wall && me.side === 'd'))) edge++;
			if (behind || (g.uphill && me.side === 'a' && foeFirm)) edge--;
			if (o.do === 'shoot') edge--;
			if (foe.state === 'scattered' || ord(foe).do === 'withdraw') edge++;
			const pikes = foeFirm && foe.type === 'polearms';
			let times = 1;
			if (charging && !pikes) times++;
			if (a.horse && !b.horse && !pikes && !foeFirm) times++;
			if (firm && me.type === 'polearms') times++;
			let n = Math.max(1, Math.floor(me.n / foes(me)));
			n = Math.max(1, Math.round(Math.min(n, foe.n * 2) * times * (1 + 0.1 * g.heart[me.side])));
			const hero = me.hero && !away.has(me.id) ? g.heroes[me.hero] : undefined;
			if (hero) n += Math.ceil(hero.dice / 2);
			if (edge < 0) n = Math.floor(n / (1 - edge));
			return { n, hits: Math.min(foe.n, roll(n, Math.max(4, 6 - Math.max(0, edge)))) };
		};
		const [p, q] = [blow(x, y), blow(y, x)];
		for (const [me, foe, r] of [
			[x, y, p],
			[y, x, q]
		] as const) {
			const line = lines.get(me.id)!;
			line.rolled += r.n;
			line.hits += r.hits;
			lines.get(foe.id)!.lost += r.hits;
			if (!line.at) line.at = { army: foe.army, type: foe.type };
		}
		strike(y, p.hits);
		strike(x, q.hits);
		for (const [u, foe, diff] of [
			[x, y, q.hits - p.hits],
			[y, x, p.hits - q.hits]
		] as const) {
			if (!present(u) || !present(foe)) continue;
			if (u.state === 'scattered' || ord(u).do === 'withdraw') {
				if (u.state === 'scattered') out(u, 'fled');
				continue;
			}
			if (diff <= 0) continue;
			const more = u.n >= foe.n * 3 ? 2 : u.n >= foe.n * 2 ? 1 : 0;
			const scary = foe.hero && !away.has(foe.id) && g.heroes[foe.hero]?.fear ? 1 : 0;
			morale(u, more - diff - scary);
		}
	};
	const late = (l: Contact[]) => l.every((c) => c.flank);
	for (const l of pairs.values()) if (!late(l)) melee(l);
	for (const l of pairs.values()) if (late(l)) melee(l);

	// Losses, lost leaders, and the end of the round.
	for (const u of fallen) morale(u, -1);
	for (const u of here) {
		const line = lines.get(u.id)!;
		if (present(u)) {
			const o = ord(u);
			if (o.do === 'withdraw') out(u, 'left');
			else if (u.n * 3 <= u.full) {
				out(u, 'fled');
				broke[u.side] = true;
			} else {
				if (!u.shaken && (u.full - u.n) * 3 >= u.full) {
					u.shaken = true;
					morale(u, 0);
				}
				if (o.do === 'rally' && u.state === 'scattered' && !failed.has(u.id)) {
					u.state = 'ready';
					line.note = 'rallied';
				}
				if (u.state === 'back' && !failed.has(u.id)) u.state = 'ready';
			}
		}
		line.lost = start.get(u.id)! - u.n;
		line.end = u.state === 'out' ? u.how! : u.state;
	}
	const first = broke[f.first] && !broke[foeOf(f.first)] ? foeOf(f.first) : f.first;
	return {
		field: { ...f, round: f.round + 1, first, units, given: { a: 0, d: 0 } },
		report: { lines: [...lines.values()], heroes, first }
	};
}

/** Who has won, if the battle is over. Whoever defends only has to hold out. */
export function winner(f: Field): Side | null {
	const stands = (side: Side) => f.units.some((u) => u.side === side && fights(u));
	if (!stands('a')) return 'd';
	if (!stands('d')) return 'a';
	return f.round > f.max ? 'd' : null;
}

/** Plays on without orders until somebody has won. */
export function playOut(f: Field, g: Ground, random: () => number, d6: () => number) {
	const reports: Report[] = [];
	let field = f;
	while (!winner(field)) {
		const r = fight(field, g, { ...plan(field, g, 'a', random), ...plan(field, g, 'd', random) }, d6);
		field = r.field;
		reports.push(r.report);
	}
	return { field, reports, winner: winner(field)! };
}

/** Units of one side, group by group. Every hero joins the strongest unit of their army. */
export function muster(side: Side, armies: { id: string; troops: Troops; hero: string | null }[]): Unit[] {
	return armies.flatMap(({ id, troops, hero }) => {
		const list = (Object.entries(troops) as [Troop, number][])
			.filter(([, n]) => n > 0)
			.map(([type, n]): Unit => ({
				id: `${id}_${type}`,
				side,
				army: id,
				type,
				n,
				full: n,
				state: 'ready',
				hero: null,
				shaken: false
			}));
		const lead = [...list].sort((x, y) => TROOPS[y.type].grade * y.n - TROOPS[x.type].grade * x.n)[0];
		if (hero && lead) lead.hero = hero;
		return list;
	});
}

/** Troops left afterwards: half of the fallen come back, prisoners do not. */
export function survivors(f: Field, army: string): Troops {
	const out: Troops = {};
	for (const u of f.units) {
		if (u.army !== army || u.how === 'taken') continue;
		const n = u.n + Math.ceil((u.full - u.n) / 2);
		if (n) out[u.type] = n;
	}
	return out;
}
/** Everybody still standing left the battle in good order. */
export const orderly = (f: Field, army: string) => {
	const rest = f.units.filter((u) => u.army === army && u.n > 0 && u.how !== 'taken');
	return rest.length > 0 && rest.every((u) => u.how === 'left');
};

export interface Estimate {
	/** Share of the own unit and of the enemy that is lost on average. */
	lost: number;
	hits: number;
	/** How often the unit runs, is taken or falls. */
	broken: number;
}
/** Tries an order many times against an opponent whose orders are unknown. */
export function estimate(
	f: Field,
	g: Ground,
	side: Side,
	orders: Orders,
	unit: string,
	random: () => number,
	times = 150
): Estimate {
	const d6 = () => 1 + Math.floor(random() * 6);
	let [lost, hits, broken] = [0, 0, 0];
	const own = clean(f, g, side, orders);
	for (let i = 0; i < times; i++) {
		const { report } = fight(f, g, { ...plan(f, g, foeOf(side), random), ...own }, d6);
		const line = report.lines.find((l) => l.u === unit);
		if (!line) break;
		lost += line.lost / line.n;
		hits += line.hits;
		if (['scattered', 'fled', 'taken', 'fallen'].includes(line.end)) broken++;
	}
	return { lost: lost / times, hits: hits / times, broken: broken / times };
}
/** Chance that the attackers win from here on, if both sides fight sensibly. */
export function outlook(f: Field, g: Ground, random: () => number, times = 120): number {
	const d6 = () => 1 + Math.floor(random() * 6);
	let won = 0;
	for (let i = 0; i < times; i++) if (playOut(f, g, random, d6).winner === 'a') won++;
	return won / times;
}

/** Orders worth recommending: for each unit whatever turned out best when tried. */
export function advise(f: Field, g: Ground, side: Side, random: () => number, times = 40): Orders {
	const out = standing(f, g, side);
	for (const u of f.units) {
		if (u.side !== side || !present(u)) continue;
		let best = -Infinity;
		let chosen = out[u.id];
		for (const o of choices(f, g, u)) {
			if (o === 'withdraw' || (o === 'guard' && u.type === 'archers')) continue;
			for (const t of needsTarget(o) ? targets(f, u, o) : [undefined]) {
				const order: Order = { do: o, ...(t ? { at: t.id } : {}) };
				const e = estimate(f, g, side, { ...out, [u.id]: order }, u.id, random, times);
				const score = e.hits - e.lost * u.n - 2 * e.broken + (o === 'rally' ? 3 : 0);
				if (score > best) [best, chosen] = [score, order];
			}
		}
		out[u.id] = chosen;
	}
	return out;
}
