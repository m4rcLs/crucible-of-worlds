import {
	acting,
	carried,
	choosing,
	cost,
	decide,
	elsewhere,
	GIFT,
	ground,
	livingAvatars,
	matches,
	npcs,
	struck,
	teller,
	told,
	total,
	turnOf,
	type Action,
	type Battle,
	type Command,
	type Game,
	type SeatId
} from '#lib/engine/index.ts';
import { eraseCost } from '#lib/engine/cost.ts';
import { advise } from '#lib/engine/field.ts';
import { distance } from '#lib/engine/hex.ts';
import type { LogEntry } from '#lib/shared.ts';
import { t } from '#lib/i18n.ts';
import { omenText } from '#lib/content/omen.ts';
import { Eyes, ideas, type Idea } from './ideas.ts';
import { AGES, NATURES, voice, type Voice } from './tempers.ts';

/**
 * How a god without a person decides. No language model and no hidden knowledge about others: it lists what it could
 * do, weighs that by temperament, age and place, and lets chance choose among the best.
 * Only the server thinks. What comes out is an ordinary command, so replaying a world never asks again.
 */

export interface View {
	s: Game;
	me: SeatId;
	/** Number from 0 up to but not including 1. */
	random(): number;
	/** What everyone has done so far, without anything taken back. */
	log: LogEntry[];
	/** Kinds of deeds of this turn that the others took back. It does not try them again. */
	refused?: ReadonlySet<string>;
	/** The god it plays in this age, if gods are in play. */
	god?: number | null;
}

type Duty = { k: 'god' | 'turn' | 'tale' } | { k: 'battle'; battle: Battle; side: 'a' | 'd' };

/** What the world is waiting for this NPC god to do. */
export function duty(s: Game, me: SeatId): Duty | null {
	const p = s.seats[me];
	if (!p?.npc || p.removed) return null;
	// On paper the group rolls for it on a table. Only its epilogue is its own.
	if (s.paper) return teller(s)?.seat === me ? { k: 'tale' } : null;
	for (const battle of Object.values(s.battles)) {
		if (battle.phase === 'choice') {
			const side = battle.winner!;
			if ((side === 'a' ? battle.att : battle.def) === me) return { k: 'battle', battle, side };
			continue;
		}
		for (const side of ['a', 'd'] as const) {
			if ((side === 'a' ? battle.att : battle.def) !== me) continue;
			if (battle.phase === 'orders' ? battle.field!.given[side] === 0 : !battle.ok[side])
				return { k: 'battle', battle, side };
		}
	}
	if (choosing(s, me)) return { k: 'god' };
	if (acting(s).includes(me)) return { k: 'turn' };
	return teller(s)?.seat === me ? { k: 'tale' } : null;
}
/** The next NPC god that has something to do. Gods without people have nobody to play with, so they rest. */
export const next = (s: Game): SeatId | null => npcs(s).find((p) => duty(s, p.id))?.id ?? null;

export function think(v: View): Command | null {
	const { s, me } = v;
	const now = duty(s, me);
	switch (now?.k) {
		case 'god':
			return { do: 'keepGod', n: v.random() < 0.5 ? 0 : 1 };
		case 'battle':
			return fight(v, now.battle, now.side);
		case 'tale':
			return tell(v);
		case 'turn':
			return play({ ...v, s: turnOf(s, me) });
	}
	return null;
}

function fight(v: View, b: Battle, side: 'a' | 'd'): Command {
	const { s, me, random } = v;
	if (b.phase === 'bonuses') return { do: 'agree', battle: b.id };
	if (b.phase === 'orders')
		return { do: 'orders', battle: b.id, orders: advise(b.field!, ground(s, b), side, random, 12) };
	const temper = s.seats[me].npc!.temper;
	const e = new Eyes(s, me, random);
	const fierce = temper === 'warlord' || temper === 'tempter';
	if (b.kind === 'duel') {
		const loser = s.avatars[b.losers[0]];
		const mild = temper === 'mother' || (e.harsh === 'gentle' && e.person(loser.by));
		const slay = mild ? 0 : e.harsh === 'merciless' ? (fierce ? 0.6 : 0.25) : fierce ? 0.2 : 0;
		const x = random();
		const loot = carried(s, loser.id)[0];
		return {
			do: 'decide',
			battle: b.id,
			fate: x < slay ? 'slay' : !mild && x < slay + 0.45 ? 'wound' : 'spare',
			artifact: mild ? undefined : loot?.id
		};
	}
	const cruel = e.harsh === 'merciless' && fierce;
	const price = eraseCost(s, 'army', null).value;
	const destroy = cruel && s.seats[me].power >= price + 4 && random() < 0.4 ? b.losers.slice(0, 1) : [];
	const city = temper === 'mother' ? 'leave' : cruel && random() < 0.25 ? 'ruin' : 'occupy';
	return { do: 'decide', battle: b.id, destroy, city };
}

/** Its part of the last words, in the language of the world. */
function tell({ s, me, random }: View): Command {
	const now = teller(s)!;
	const { temper } = s.seats[me].npc!;
	const all = [1, 2, 3].map((n) => t(`npc_end_${temper}_${n}`, { world: s.name }, s.lang));
	const from = Math.floor(random() * all.length);
	return { do: 'epilogue', lines: Array.from({ length: now.say }, (_, i) => all[(from + i) % all.length]) };
}

/** Deeds that are worth waiting for. */
const BIG = new Set(['race', 'avatar', 'artifact', 'advance', 'catastrophe', 'city', 'declare']);

/** One step of its turn. */
function play(v: View): Command {
	const { s, me, random } = v;
	const { power, npc } = s.seats[me];
	const nature = NATURES[npc!.temper];

	// Free of charge: what its heroes carry, and an objective it has just met.
	for (const x of livingAvatars(s).filter((y) => y.by === me)) {
		const bag = carried(s, x.id);
		const loose = bag.find((y) => !y.equipped && y.bonus > 0);
		if (loose && bag.filter((y) => y.equipped).length < 3) return { do: 'equip', artifact: loose.id, on: true };
	}
	const goal = s.goals && !s.goals.done ? matches(s, me).find((m) => !m.word) : undefined;
	if (goal) return { do: 'fulfil', card: goal.card };

	const own = v.log.filter((e) => e.seat === me && !e.data.quiet);
	const reply = !own.some((e) => e.round === s.round) && omen(new Eyes(s, me, random, v.log));
	if (reply) return reply;
	const turn = own.filter((e) => e.round === s.round && typeof e.data.paid === 'number');
	const lately = own.filter((e) => e.round >= s.round - 2 && e.round < s.round && typeof e.data.paid === 'number');
	const end = (say?: string): Command => ({ do: 'endTurn', ...(say ? { say } : {}) });
	if (turn.length >= nature.most) return end();

	const e = new Eyes(s, me, random, v.log);
	const price = (a: Action) => total(cost(s, me, a));
	const trial = (a: Action) =>
		decide(s, { do: 'act', action: a }, { seat: me, now: 0, seq: 1e9, d6: () => 3, random: () => 0.5 });
	const list = ideas(e)
		.filter((x) => !v.refused?.has(x.deed))
		.map((x) => {
			let w = x.fit * AGES[x.deed][s.age] * (nature.likes[x.deed] ?? 1);
			// The same thing again and again is dull, above all for a trickster.
			w *= 0.45 ** turn.filter((y) => y.type === x.deed).length;
			if (npc!.temper === 'trickster' && lately.some((y) => y.type === x.deed)) w *= 0.3;
			w *= 1 + nature.whim * (2 * random() - 1) * 0.6;
			return { ...x, w: Math.max(0, w), price: price(x.a) };
		})
		.filter((x) => x.w > 0.02 && x.price <= Math.max(power, BIG.has(x.deed) ? power + 9 : 0));
	if (s.gods && v.god !== undefined && v.god !== null)
		for (const x of list) {
			if (x.price > power) continue;
			const r = trial(x.a);
			// It serves its own god a little, just as a person would.
			if (r.ok && r.events.some((y) => y.data.fed?.includes(v.god))) x.w *= 1.6;
		}

	while (list.length) {
		list.sort((a, b) => b.w - a.w);
		const best = list.slice(0, 6);
		// Little power left brings a bonus in the next round, so ending becomes more attractive.
		const rest = power <= s.settings.power.low ? 0.5 : turn.length > 2 ? 0.2 : 0;
		let x = random() * (best.reduce((n, y) => n + y.w ** 2, 0) + (turn.length ? rest : rest / 2));
		const chosen = best.find((y) => (x -= y.w ** 2) < 0);
		if (!chosen) return end();
		if (chosen.price > power) {
			// Too dear today. Sometimes the plan is worth waiting for.
			if (random() < 0.45) return end(reason(v, 'save'));
		} else {
			const a = cheaper(e, chosen, price);
			for (const y of a === chosen.a ? [a] : [a, chosen.a])
				if (trial(y).ok) return { do: 'act', action: { ...y, say: reason(v, voice(chosen.deed, chosen.dir)) } };
		}
		list.splice(list.indexOf(chosen), 1);
	}
	return end();
}

/** Its answer to what the Director has announced. It thinks about that once, before its first deed of the round. */
function omen(e: Eyes): Command | undefined {
	const { s, me } = e;
	const o = s.director?.omen;
	if (!o) return undefined;
	const { power, npc } = s.seats[me];
	const temper = npc!.temper;
	const mine = struck(s, o).seats.includes(me);
	const base = { do: 'omen', id: o.id };
	const chance = (n: number) => e.r() < n;
	const guard = { mother: 0.9, smith: 0.75, shaper: 0.6, warlord: 0.55, tempter: 0.45, trickster: 0.35 }[temper];
	const rest = o.prevent - told(o);
	const pays = (n: number) => power >= n && (power >= n + 2 || o.weight > 1);
	if (o.mood < 0 && mine) {
		const away = elsewhere(s).filter((x) => {
			const hit = struck(s, x);
			return !hit.seats.includes(me) && (!hit.seats.length || e.mayHarm(hit.seats, hit.races[0] ?? null));
		});
		if (away.length && pays(o.redirect) && chance(temper === 'trickster' || temper === 'warlord' ? 0.6 : 0.3))
			return { ...base, how: 'redirect', hex: away[0].hex, ref: away[0].ref?.id };
		if (chance(guard)) {
			if (pays(rest)) return { ...base, how: 'prevent', amount: rest };
			// Too much for one alone. Perhaps the others help, and otherwise the power comes back.
			if (rest > 1 && power >= 3 && !o.paid[me]) return { ...base, how: 'prevent', amount: Math.min(rest, power >> 1) };
		}
	}
	// A mother also helps others, if someone has already begun.
	if (o.mood < 0 && temper === 'mother' && told(o) && pays(rest) && chance(0.5))
		return { ...base, how: 'prevent', amount: rest };
	if (o.mood > 0 && !mine && ['trickster', 'tempter'].includes(temper) && pays(o.redirect)) {
		const here = elsewhere(s).find((x) => struck(s, x).seats.includes(me));
		if (here && chance(0.4)) return { ...base, how: 'redirect', hex: here.hex, ref: here.ref?.id };
	}
	if (!o.use && chance(temper === 'tempter' ? 0.5 : 0.25)) {
		const race = s.races[(o.ref?.t === 'race' ? o.ref.id : s.map!.owner[o.hex]) ?? ''] ?? null;
		const gift = e.pick(
			(['artifact', 'order', 'avatar'] as const).filter((x) => GIFT[x] + 2 <= power && (x === 'avatar' || race))
		);
		if (!gift) return undefined;
		const about = { title: omenText(o, 't', s.lang) };
		const command = {
			...base,
			how: 'use',
			gift,
			name: e.name(gift === 'avatar' ? 'person' : gift, race),
			strength: t('omen_strong', about, s.lang).slice(0, 60),
			weakness: t('omen_weak', about, s.lang).slice(0, 60)
		};
		if (decide(s, command, { seat: me, now: 0, seq: 1e9, d6: () => 3, random: () => 0.5 }).ok) return command;
	}
	return undefined;
}

/** Lets one of its heroes on the spot do the deed, if that costs less. */
function cheaper(e: Eyes, { deed, a }: Idea, price: (a: Action) => number): Action {
	const { s, me } = e;
	const hex = a.do === 'commandCity' ? s.cities[a.city]?.hex : a.city ? s.cities[a.city]?.hex : a.hex;
	const fits = ['city', 'race', 'grow', 'build', 'artifact', 'army', 'order'].includes(deed);
	if (!fits || hex === undefined || (deed === 'race' && !s.settings.limits.avatarRace)) return a;
	const hero = livingAvatars(s).find(
		(v) => v.by === me && !s.deeds[v.id] && distance(s.map!, v.hex, hex) <= 1 && !(deed === 'race' && v.madeRace)
	);
	const b = hero && { ...a, via: hero.id };
	return b && price(b) < price(a) ? b : a;
}

/** A short reason, not every time and never one that any NPC god has just given. The key belongs to a text in every language. */
function reason({ s, me, random, log }: View, about: Voice): string | undefined {
	if (random() < 0.4) return undefined;
	const said = log.flatMap((e) => (e.data.say ? [e.data.say as string] : [])).slice(-10);
	const { temper } = s.seats[me].npc!;
	return [`${temper}_${about}`, `any_${about}`].find((k) => !said.includes(k));
}
