import { perform, text } from './actions.ts';
import { gifts, has, type Gift, type Storyteller } from './catalog.ts';
import { FATES, Lay } from './fates.ts';
import { distance } from './hex.ts';
import { alive, find, players } from './query.ts';
import { need, Reject, Tx } from './tx.ts';
import { price } from './watch.ts';
import type { Action, Director, Game, Omen, Ref, SeatId, Spot, Whereabouts } from './types.ts';

/**
 * The Director watches the world and tells its story on. It has no seat and no power. At the start of a round it
 * announces an event, and at the end of the round the event happens. Until then the gods can answer.
 */

/** How each storyteller works. The numbers come from simulated worlds (docs/planning/12-next-features.md). */
export const TELLERS: Record<
	Storyteller,
	{
		/** How likely an event is after no, one or two quiet rounds. After three it is certain. */
		chance: [number, number, number];
		/** How likely it is a bad one, in a calm world and in a tense one. */
		bad: [number, number];
		/** From this tension on it shows mercy. */
		mercy: number;
	}
> = {
	chronicler: { chance: [0.15, 0.45, 0.75], bad: [0.75, 0.35], mercy: 6 },
	gardener: { chance: [0, 0.1, 0.3], bad: [0.35, 0.1], mercy: 4 },
	gambler: { chance: [0.5, 0.5, 0.5], bad: [0.6, 0.6], mercy: 8 }
};
/** Rounds at the start of an age in which nothing happens. */
export const CALM = 2;
/** After so many quiet rounds something happens for certain. */
export const PATIENCE = 3;

export const PREVENT = [3, 4, 6];
const REDIRECT = [2, 3, 4];
/** What it costs to make something of an event. */
export const GIFT: Record<Gift, number> = { artifact: 2, order: 3, avatar: 4 };
/** How far away an event can be sent, unless there is only one place left. */
const NEAR = 10;

export const storyteller = (s: Game): Storyteller | null => {
	const x = s.settings.turns.director ?? 'off';
	return x === 'off' ? null : x;
};

/** What is left of old grief after one round. */
const FADE = 0.6;
const HEAT: Record<string, number> = { war: 2, battle: 1, duel: 1, catastrophe: 3, peace: -2, alliance: -1 };
/** Remembers wars, losses and catastrophes. */
export function feel(tx: Tx, type: string, d: Record<string, any>) {
	if (!tx.s.director) return;
	let n = HEAT[type] ?? 0;
	if (type === 'outcome') n = (d.fate ? 2 : 0) + (d.destroyed?.length ?? 0);
	if (type === 'fate') n = d.fate === 'slay' ? 2 : 0;
	if (n) tx.set('director.heat', Math.min(12, Math.max(0, tx.s.director.heat + n)));
}
/** How much the world suffers right now, from 0 to 10. */
export function tension(s: Game): number {
	const wars = alive(s.races).reduce(
		(n, r) =>
			n + Object.entries(r.relations).filter(([id, x]) => x === 'war' && r.id < id && !s.races[id]?.gone).length,
		0
	);
	return Math.min(10, Math.round((s.director?.heat ?? 0) + Math.min(3, wars)));
}
/** What a god has given against the announced event so far. */
export const given = (s: Game, seat: SeatId): number => s.director?.omen?.paid[seat] ?? 0;
/** What all of them have given. */
export const told = (o: Omen): number => Object.values(o.paid).reduce((a, b) => a + b, 0);

/** Peoples and gods an event would strike. */
export function struck(s: Game, at: Spot): { races: string[]; seats: SeatId[] } {
	const races = new Set<string>();
	const seats = new Set<SeatId>();
	for (const h of at.hexes) if (s.map!.owner[h]) races.add(s.map!.owner[h]!);
	for (const ref of [at.ref, at.other]) {
		const x = ref && find(s, ref);
		if (!x) continue;
		if (ref.t === 'race') races.add(ref.id);
		else if (x.race) races.add(x.race);
		if (x.by) seats.add(x.by);
	}
	for (const id of races) for (const c of s.races[id]?.creators ?? []) seats.add(c);
	return { races: [...races], seats: [...seats] };
}

/** Has the last bad event already struck the same ones? In a world of one god only the peoples count. */
function again(s: Game, at: Spot): boolean {
	const last = s.director!.last[0];
	if (!last || last.mood >= 0) return false;
	const now = struck(s, at);
	const things = [at.ref?.id, at.other?.id].filter((x) => x !== undefined);
	return (
		now.races.some((x) => last.races.includes(x)) ||
		things.some((x) => last.hit.includes(x)) ||
		(players(s).length > 1 && now.seats.some((x) => last.seats.includes(x)))
	);
}

/** Where on the map something is, for people. The names stay as they were at that time. */
export function whereabouts(s: Game, hex: number): Whereabouts {
	const m = s.map!;
	const town = alive(s.cities)
		.map((c) => ({ c, d: distance(m, c.hex, hex) }))
		.filter((x) => x.d <= 2)
		.sort((a, b) => a.d - b.d)[0];
	if (town) return { k: 'city', name: town.c.name };
	const region = Object.values(m.places).find((p) => p.region && p.hexes.includes(hex));
	if (region) return { k: 'region', name: region.name };
	const owner = m.owner[hex] && s.races[m.owner[hex]!];
	if (owner) return { k: 'race', name: owner.name };
	const [x, y] = [(hex % m.w) / m.w, Math.floor(hex / m.w) / m.h];
	const at = (y < 0.34 ? 'n' : y > 0.66 ? 's' : '') + (x < 0.34 ? 'w' : x > 0.66 ? 'e' : '');
	return { k: has(m.terrain[hex], 'water') ? 'sea' : 'wild', at: at || 'c' };
}

function pick<T>(tx: Tx, list: T[], worth: (x: T) => number): T | undefined {
	const all = list.map((x) => ({ x, w: Math.max(0, worth(x)) }));
	let at = tx.random() * all.reduce((n, y) => n + y.w, 0);
	return all.find((y) => y.w > 0 && (at -= y.w) < 0)?.x;
}

/** The start of a round: is it time for an event, and for which one? */
export function foretell(tx: Tx) {
	const who = storyteller(tx.s);
	if (!who) {
		if (tx.s.director) tx.set('director', null);
		return;
	}
	// If the group brings in a Director later, the rounds before were quiet ones.
	const quietly = Math.min(PATIENCE, tx.s.ageRound - 1);
	const old: Director = tx.s.director ?? { quiet: quietly, heat: 0, told: 0, last: [], omen: null };
	const fresh = tx.s.ageRound <= 1;
	const grief = tension({ ...tx.s, director: old });
	tx.set('director', {
		...old,
		heat: Math.floor(old.heat * FADE),
		quiet: fresh ? 0 : old.quiet,
		told: fresh ? 0 : old.told,
		omen: null
	});
	const { quiet } = tx.s.director!;
	const time = tx.s.ageRound > CALM && (quiet >= PATIENCE || tx.random() < TELLERS[who].chance[quiet]);
	const omen = time ? choose(tx, who, grief) : null;
	if (!omen) return tx.set('director.quiet', quiet + 1);
	tx.set('director.quiet', 0);
	tx.set('director.told', tx.s.director!.told + 1);
	tx.set('director.seen', [omen.key, ...(tx.s.director!.seen ?? [])].slice(0, 2));
	tx.set('director.omen', omen);
	tx.log('omen', { ...about(omen), prevent: omen.prevent }, { seat: null });
}

/** What the chronicle keeps of an event. */
const about = (o: Omen) => ({
	key: o.key,
	mood: o.mood,
	name: o.name,
	other: o.with,
	place: o.place,
	hex: o.hex,
	hexes: o.hexes,
	...(o.ref ? { ref: o.ref } : {})
});

function choose(tx: Tx, who: Storyteller, grief: number): Omen | null {
	const { s } = tx;
	const d = s.director!;
	const w = new Lay(s);
	const rule = TELLERS[who];
	const last = d.last[0];
	const mercy = grief >= rule.mercy;
	const share = rule.bad[0] + (rule.bad[1] - rule.bad[0]) * Math.min(1, grief / 6);
	// After a great blow the world gets time to breathe.
	const bad = !(last && last.mood < 0 && last.weight === 3) && tx.random() < share * (mercy ? 0.4 : 1);
	// The Chronicler builds waves: every event of an age may weigh more than the one before, and every age begins higher.
	const most = mercy
		? 1
		: who === 'chronicler'
			? Math.min(3, 1 + Math.floor((s.age + d.told + 1) / 2))
			: who === 'gardener'
				? 2
				: 3;
	const weigh = (key: string) => {
		const f = FATES[key];
		const before = d.last.findIndex((x) => x.key === key);
		return (
			f.ages[s.age] *
			(f.urge?.(w) ?? 1) *
			// One thing leads to another.
			(last && f.after.includes(last.key) ? 5 : 1) *
			(d.seen?.includes(key) ? 0 : before < 0 ? 1 : 0.3) *
			(who === 'chronicler' && f.mood < 0 && f.weight === most ? 1.8 : 1)
		);
	};
	for (const dark of [bad, !bad]) {
		if (dark && !bad && mercy) break;
		let list = Object.keys(FATES).filter((k) =>
			dark ? FATES[k].mood < 0 && FATES[k].weight <= most : FATES[k].mood >= 0
		);
		while (list.length) {
			const key = pick(tx, list, weigh);
			if (!key) break;
			const f = FATES[key];
			const linked = !!last && f.after.includes(last.key);
			const spots = f
				.where(w)
				.filter((x) => !dark || !again(s, x))
				.map((x) => ({ x, races: struck(s, x).races }));
			// Events look for people, once there are some. Consequences look for those it concerned.
			const lived = spots.filter((y) => y.races.length);
			const some = lived.length && tx.random() < (s.age ? 0.9 : 0.5) ? lived : spots;
			const at = pick(tx, some, (y) => (linked && y.races.some((r) => last.races.includes(r)) ? 8 : 1))?.x;
			if (at) return make(tx, key, at);
			list = list.filter((k) => k !== key);
		}
	}
	return null;
}

function make(tx: Tx, key: string, at: Spot): Omen {
	const f = FATES[key];
	return {
		id: tx.id('w'),
		key,
		round: tx.s.round,
		mood: f.mood,
		weight: f.weight,
		...placed(tx.s, at),
		prevent: PREVENT[f.weight - 1],
		redirect: REDIRECT[f.weight - 1],
		paid: {},
		moved: null,
		use: null
	};
}
const placed = (s: Game, at: Spot) => ({
	hex: at.hex,
	hexes: at.hexes,
	ref: at.ref,
	other: at.other,
	name: (at.ref && find(s, at.ref)?.name) ?? '',
	with: (at.other && find(s, at.other)?.name) ?? '',
	place: whereabouts(s, at.hex)
});
const same = (a?: Ref, b?: Ref) => a?.t === b?.t && a?.id === b?.id;
const alike = (a: Spot, b: Spot) => (a.ref || b.ref ? same(a.ref, b.ref) && same(a.other, b.other) : a.hex === b.hex);

/** Other places the announced event could strike, nearest first. */
export function elsewhere(s: Game, most = 6): Spot[] {
	const o = s.director?.omen;
	if (!o || o.moved) return [];
	const all = FATES[o.key]
		.where(new Lay(s))
		.filter((x) => !alike(x, o) && (o.mood >= 0 || !again(s, x)))
		.map((x) => ({ x, d: distance(s.map!, x.hex, o.hex) }))
		.sort((a, b) => a.d - b.d || a.x.hex - b.x.hex);
	if (o.ref) {
		const near = all.filter((y) => y.d <= NEAR);
		return (near.length ? near : all.slice(0, 1)).slice(0, most).map((y) => y.x);
	}
	// Land lies everywhere, so the places should differ: in every direction, and not on top of the old one.
	const out: Spot[] = [];
	for (const { x, d } of all) {
		if (d < 2 || d > NEAR || out.length >= most) continue;
		if (out.every((y) => distance(s.map!, y.hex, x.hex) >= 3)) out.push(x);
	}
	return out;
}

/** Power that a god pays for an answer, or gets back. */
function charge(tx: Tx, seat: SeatId, n: number) {
	const p = tx.s.seats[seat];
	need(p.power >= n, 'power', { need: n, have: p.power });
	tx.set(`seats.${seat}.power`, p.power - n);
	tx.set(`seats.${seat}.spent.event`, Math.max(0, (p.spent.event ?? 0) + n));
}
function giveBack(tx: Tx, o: Omen, all: boolean) {
	for (const [id, n] of Object.entries(o.paid)) if (n) charge(tx, id, -n);
	if (all && o.use) charge(tx, o.use.seat, -o.use.paid);
}

/** What a god wants to have made of the event, as an ordinary deed. */
function gift(s: Game, o: Omen, c: Record<string, any>): Action {
	const [order, calling, artifact] = FATES[o.key].kin;
	const name = text(c.name, 60);
	const race = o.ref?.t === 'race' ? o.ref.id : (o.ref && find(s, o.ref)?.race) || s.map!.owner[o.hex];
	const folk = race && s.races[race] && !s.races[race].gone ? race : null;
	switch (c.gift) {
		case 'avatar': {
			const trait = (x: unknown) => [{ name: text(x, 60) || name, when: { on: 'always' } }];
			const [strengths, weaknesses] = [trait(c.strength), trait(c.weakness)];
			return { do: 'createAvatar', hex: o.hex, race: folk, name, calling, form: 'mortal', strengths, weaknesses };
		}
		case 'order': {
			need(folk, 'omenFolk');
			const inside = s.map!.owner[o.hex] === folk ? { hex: o.hex } : {};
			return { do: 'createOrder', race: folk, name, kind: order, ...inside };
		}
	}
	const target =
		o.ref && ['race', 'city', 'order', 'avatar'].includes(o.ref.t) ? o.ref : folk && { t: 'race', id: folk };
	need(target, 'omenFolk');
	return { do: 'event', task: 'artifact', target, name, artifactKind: artifact, bonus: 1 };
}

export function answer(tx: Tx, seat: SeatId, c: Record<string, any>) {
	const { s } = tx;
	const o = s.director?.omen;
	need(s.phase === 'playing' && s.stage === 'turns', 'notNow');
	need(o && (c.id === undefined || c.id === o.id), 'omenGone');
	need(s.seats[seat].inGame, 'notNow');
	switch (c.how) {
		case 'prevent': {
			const rest = o.prevent - told(o);
			const n = Math.min(rest, Math.round(Number(c.amount) || 0));
			need(n > 0, 'omenAmount');
			charge(tx, seat, n);
			const paid = { ...o.paid, [seat]: (o.paid[seat] ?? 0) + n };
			tx.set('director.omen.paid', paid);
			if (n < rest) {
				tx.log('omenGive', { key: o.key, n, rest: rest - n, hex: o.hex });
				return;
			}
			if (o.use) charge(tx, o.use.seat, -o.use.paid);
			tx.set('director.omen', null);
			tx.log('omenAverted', { ...about(o), by: Object.keys(paid).map((x) => s.seats[x].name) });
			return;
		}
		case 'redirect': {
			need(!o.moved, 'omenMoved');
			const to = elsewhere(s).find((x) => x.hex === c.hex && (!c.ref || x.ref?.id === c.ref));
			need(to, 'omenPlace');
			charge(tx, seat, o.redirect);
			const next: Omen = { ...o, ...placed(s, to), moved: seat };
			tx.set('director.omen', next);
			tx.log('omenMove', { ...about(next), from: o.place, was: o.name });
			return;
		}
		case 'use': {
			need(!o.use, 'omenUsed');
			need(gifts.includes(c.gift), 'bad');
			need(text(c.name, 60), 'name');
			const action = gift(s, o, c);
			const paid = GIFT[c.gift as Gift];
			charge(tx, seat, paid);
			// Would it work if the event happened now?
			perform(new Tx(tx.s, { ...tx.ctx }), seat, action);
			tx.set('director.omen.use', { seat, gift: c.gift, action, paid });
			tx.log('omenUse', { key: o.key, gift: c.gift, what: action.name, hex: o.hex });
			return;
		}
	}
	throw new Reject('bad');
}

/** The end of a round: what was announced happens, if the world still allows it. */
export function strike(tx: Tx) {
	const o = tx.s.director?.omen;
	if (!o) return;
	const seat = tx.ctx.seat;
	tx.ctx.seat = null;
	tx.set('director.omen', null);
	const w = new Lay(tx.s);
	const f = FATES[o.key];
	const at = f.where(w).find((x) => alike(x, o));
	giveBack(tx, o, !at);
	if (!at) tx.log('omenVoid', about(o), { seat: null });
	else {
		const { races, seats } = struck(tx.s, at);
		const now: Omen = { ...o, ...placed(tx.s, at) };
		const more = f.happen(tx, at, w);
		const d = tx.s.director!;
		const hit = [at.ref?.id, at.other?.id].filter((x) => x !== undefined);
		tx.set('director.last', [
			{ key: o.key, mood: o.mood, weight: o.weight, round: tx.s.round, races, hit, seats },
			...d.last.slice(0, 5)
		]);
		if (o.mood) tx.set('director.heat', Math.min(12, Math.max(0, d.heat + (o.mood < 0 ? o.weight : -1))));
		tx.log('omenEnd', { ...about(now), ...more }, { seat: null });
		if (o.use) bestow(tx, o);
	}
	tx.ctx.seat = seat;
}
function bestow(tx: Tx, o: Omen) {
	const { seat, action, paid } = o.use!;
	tx.ctx.seat = seat;
	const trial = new Tx(tx.s, { ...tx.ctx });
	try {
		perform(trial, seat, action);
	} catch (e) {
		if (!(e instanceof Reject)) throw e;
		// It has become impossible in the meantime. Then it costs nothing.
		charge(tx, seat, -paid);
		tx.log('fail', { what: action.do, why: e.code, params: e.params });
		return;
	}
	const from = tx.s.acts.length;
	perform(tx, seat, action);
	price(tx, from, paid);
}
