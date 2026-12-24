/** Battles with orders in the world: armies become units, results become losses, moves and wounds. */
import { alive, cityAt, trait } from './query.ts';
import { neighbours } from './hex.ts';
import { need, Tx } from './tx.ts';
import { levelUp } from './actions.ts';
import { duelMods, gone, retreat, sum, toChoice } from './battle.ts';
import * as F from './field.ts';
import type { Army, Avatar, Battle, City, Command, Game, SeatId } from './types.ts';

const other = (x: F.Side): F.Side => (x === 'a' ? 'd' : 'a');
const seatOf = (b: Battle, x: F.Side) => (x === 'a' ? b.att : b.def);
/** Nobody commands this side: the player has left, or commands the other one. */
const absent = (s: Game, b: Battle, x: F.Side) => gone(s, seatOf(b, x)) || (x === 'd' && b.att === b.def);
const fresh = (s: Game, b: Battle) => ({ a: absent(s, b, 'a') ? -1 : 0, d: absent(s, b, 'd') ? -1 : 0 });
const GROUND = ['high', 'wall', 'cover'];

export function armySize(city: City | undefined): number {
	if (!city) return 12;
	const military = city.buildings.filter((x) => ['barracks', 'forge', 'academy'].includes(x.kind)).length;
	return Math.max(12, 8 + 4 * Math.min(4, city.level)) + Math.min(4, 2 * military);
}
export const troopsKnown = (s: Game, race: string, city: string): F.Troop[] =>
	F.unlocked([...(s.races[race]?.advances ?? []), ...(s.cities[city]?.advances ?? [])]);
export const troopsOf = (s: Game, m: Army): F.Troops =>
	m.troops ?? F.suggestTroops(armySize(s.cities[m.home]), troopsKnown(s, m.race, m.home));

/** Troops for a new army: as wanted, or a sensible mixture. */
export function raise(s: Game, city: City, race: string, wanted: unknown): F.Troops {
	const size = armySize(city);
	const known = troopsKnown(s, race, city.id);
	if (!wanted || typeof wanted !== 'object') return F.suggestTroops(size, known);
	const list = Object.fromEntries(
		Object.entries(wanted).filter(([k, n]) => (F.troopTypes as string[]).includes(k) && n)
	) as F.Troops;
	const bad = F.badTroops(size, known, list);
	need(!bad, bad ?? '', { n: size, least: F.LEAST });
	return list;
}

/** What an army can be brought back to where it stands now. Only a city of its people fills all ranks. */
export function refill(s: Game, m: Army): F.Troops | null {
	const size = armySize(s.cities[m.home]);
	const now = troopsOf(s, m);
	const have = F.count(now);
	const city = cityAt(s, m.hex);
	const want = city && city.level > 0 && city.race === m.race ? size : Math.ceil(size / 2);
	if (have >= want) return null;
	const full = F.suggestTroops(want, troopsKnown(s, m.race, m.home));
	const out = { ...now };
	let left = want - have;
	// First the ranks that lack most, the rest wherever there is room.
	for (const [t, n] of Object.entries(full) as [F.Troop, number][]) {
		const add = Math.min(left, Math.max(0, n - (out[t] ?? 0)));
		if (add) out[t] = (out[t] ?? 0) + add;
		left -= add;
	}
	if (left > 0) out.light = (out.light ?? 0) + left;
	return out;
}

function heroOf(v: Avatar): F.Hero {
	return {
		id: v.id,
		name: v.name,
		level: v.level,
		dice: v.calling === 'fighter' || v.calling === 'cleric' || v.tier !== 'heroic' ? v.level : Math.ceil(v.level / 2),
		breath: v.form === 'dragon' || v.form === 'wyrm',
		fear: v.tier !== 'heroic' || v.form === 'dragon' || v.form === 'demon'
	};
}

/** Everything about the place and the armies that matters, as both sides can see it. */
export function ground(s: Game, b: Battle): F.Ground {
	const on = (key: string) => b.mods.some((m) => m.on && m.key === key);
	const heart = (x: F.Side) => {
		const n = b.mods.filter((m) => m.on && m.side === x && !GROUND.includes(m.key)).reduce((k, m) => k + m.value, 0);
		return Math.max(-3, Math.min(3, n));
	};
	const heroes: Record<string, F.Hero> = {};
	const list: Record<F.Side, Avatar[]> = { a: [], d: [] };
	for (const u of b.field?.units ?? [])
		if (u.hero && s.avatars[u.hero]?.alive) {
			heroes[u.hero] = heroOf(s.avatars[u.hero]);
			list[u.side].push(s.avatars[u.hero]);
		}
	const duels: F.Ground['duels'] = {};
	for (const x of list.a)
		for (const y of list.d) {
			const d: Battle = { ...b, kind: 'duel', a: [x.id], d: [y.id], mods: [] };
			d.mods = duelMods(s, d);
			duels[`${x.id}:${y.id}`] = [sum(s, d, 'a'), sum(s, d, 'd')];
		}
	const climate = s.map!.climate[b.hex];
	return {
		rough: trait(s, b.hex, 'rough') || trait(s, b.hex, 'cover'),
		uphill: on('high'),
		cover: on('cover'),
		wall: on('wall'),
		dim: climate === 'fog' || climate === 'storm',
		heart: { a: heart('a'), d: heart('d') },
		heroes,
		duels
	};
}

/** Draws up both sides and decides who acts first. */
export function drawUp(tx: Tx, id: string) {
	const s = tx.s;
	const b = s.battles[id];
	const units = (side: F.Side) =>
		F.muster(
			side,
			b[side].map((x) => {
				const m = s.armies[x];
				return { id: x, troops: troopsOf(s, m), hero: m.leader && s.avatars[m.leader]?.alive ? m.leader : null };
			})
		);
	const lead = (x: F.Side) => {
		const best = Math.max(0, ...b[x].map((m) => s.avatars[s.armies[m].leader ?? '']?.level ?? 0));
		return tx.roll(2).reduce((p, q) => p + q, best);
	};
	let [p, q] = [lead('a'), lead('d')];
	for (let i = 0; p === q && i < 50; i++) [p, q] = [lead('a'), lead('d')];
	const field: F.Field = {
		round: 1,
		max: s.settings.battle.rounds || 6,
		first: p > q ? 'a' : 'd',
		units: [...units('a'), ...units('d')],
		given: fresh(s, b),
		quick: { a: false, d: false }
	};
	tx.set(`battles.${id}.phase`, 'orders');
	tx.set(`battles.${id}.field`, field);
}

/** Goes on as soon as nobody has to be waited for. */
export function proceed(tx: Tx, id: string, now: Partial<Record<F.Side, unknown>> = {}) {
	const s = tx.s;
	const b = s.battles[id];
	const f = b?.field;
	if (!f || b.phase !== 'orders') return;
	const sides = ['a', 'd'] as const;
	if (s.settings.battle.rounds === 0 || sides.every((x) => f.quick[x] || absent(s, b, x))) return playAll(tx, id);
	if (!f.given.a || !f.given.d) return;
	const g = ground(s, b);
	const orders = (x: F.Side) =>
		f.given[x] > 0 ? F.clean(f, g, x, now[x] ?? tx.hidden.orders(f.given[x], seatOf(b, x))) : F.standing(f, g, x);
	const r = F.fight(f, g, { ...orders('a'), ...orders('d') }, () => tx.roll(1)[0]);
	settle(tx, id, r.field, [r.report]);
}

export function playAll(tx: Tx, id: string) {
	const b = tx.s.battles[id];
	const r = F.playOut(
		b.field!,
		ground(tx.s, b),
		() => tx.random(),
		() => tx.roll(1)[0]
	);
	settle(tx, id, r.field, r.reports);
}

const wound = (tx: Tx, id: string) => {
	const v = tx.s.avatars[id];
	tx.set(`avatars.${id}.marks`, [
		...v.marks,
		{ name: tx.s.lang === 'de' ? 'Wunde' : 'Wound', good: false, until: tx.s.round + 2 }
	]);
};

/** Carries the result of one or more rounds over into the world. */
function settle(tx: Tx, id: string, field: F.Field, reports: F.Report[]) {
	const b = tx.s.battles[id];
	const from = b.field!.round;
	const names = Object.fromEntries([...b.a, ...b.d].map((x) => [x, tx.s.armies[x].name]));
	tx.set(`battles.${id}.field`, { ...field, given: fresh(tx.s, b) });
	tx.log(
		'field',
		{
			battle: id,
			hex: b.hex,
			from,
			rounds: reports,
			names,
			// Losses per army over all these rounds, for one sentence in the chronicle.
			lost: Object.keys(names).map((x) => [
				names[x],
				reports
					.flatMap((r) => r.lines)
					.filter((l) => l.army === x)
					.reduce((n, l) => n + l.lost, 0)
			])
		},
		{ seat: null }
	);
	for (const h of reports.flatMap((r) => r.heroes)) {
		if (h.do !== 'duel' || !h.foe) continue;
		const [won, lost] = h.won ? [h.id, h.foe] : [h.foe, h.id];
		if (h.margin! >= 3) wound(tx, lost);
		retreat(tx, lost);
		levelUp(tx, won);
	}
	for (const u of field.units)
		if (u.hero && u.how === 'fallen' && b.field!.units.some((x) => x.id === u.id && x.state !== 'out'))
			wound(tx, u.hero);

	const won = F.winner(field);
	if (!won) return;
	const lose = other(won);
	const losers: string[] = [];
	for (const x of [...b.a, ...b.d]) {
		const mine = b[won].includes(x);
		const troops = F.survivors(field, x);
		tx.set(`armies.${x}.troops`, troops);
		if (mine ? F.count(troops) > 0 : F.orderly(field, x) && (lose === 'a' || stepBack(tx, x, b.hex))) continue;
		tx.set(`armies.${x}.state`, 'scattered');
		if (!mine) losers.push(x);
	}
	tx.set(`battles.${id}.losers`, losers);
	tx.set(`battles.${id}.${lose}`, []);
	for (const x of b[won]) levelUp(tx, tx.s.armies[x].leader);
	toChoice(tx, id, won);
}

/** Defenders who left in good order make room. */
function stepBack(tx: Tx, id: string, hex: number): boolean {
	const s = tx.s;
	const free = neighbours(s.map!, hex).filter(
		(h) =>
			!trait(s, h, 'impassable') &&
			!trait(s, h, 'water') &&
			!alive(s.armies).some((m) => m.hex === h && m.race !== s.armies[id].race)
	);
	if (!free.length) return false;
	const to = free[Math.floor(tx.random() * free.length)];
	tx.set(`armies.${id}.hex`, to);
	const leader = s.armies[id].leader;
	if (leader && s.avatars[leader]?.alive) tx.set(`avatars.${leader}.hex`, to);
	return true;
}

/** Orders of a player as they are stored, or null if they are not theirs to give. */
export function readOrders(s: Game, seat: SeatId, c: Command): F.Orders | null {
	const b = typeof c.battle === 'string' && Object.hasOwn(s.battles, c.battle) ? s.battles[c.battle] : undefined;
	if (!b?.field || b.phase !== 'orders' || !c.orders) return null;
	const side = seat === b.att ? 'a' : seat === b.def ? 'd' : null;
	return side && F.clean(b.field, ground(s, b), side, c.orders);
}

/** Only that orders were given becomes known, never which. `force` lets a side without orders hold its ground. */
export function giveOrders(tx: Tx, seat: SeatId, c: Command, force: boolean) {
	const b = tx.s.battles[c.battle];
	need(b?.phase === 'orders' && b.field, 'missing');
	const side = seat === b.att ? 'a' : seat === b.def ? 'd' : null;
	need(side || force, 'notYours');
	const orders = readOrders(tx.s, seat, c);
	need(orders || force, 'bad');
	const given = { ...b.field.given };
	if (side && orders) given[side] = tx.ctx.seq;
	const late = (['a', 'd'] as const).filter((x) => !given[x]);
	if (force) for (const x of late) given[x] = -1;
	tx.set(`battles.${b.id}.field.given`, given);
	if (force && late.length)
		tx.log('ordersForced', { names: late.map((x) => tx.s.seats[seatOf(b, x)]?.name ?? '?'), hex: b.hex });
	else tx.log('orders', { quiet: true, battle: b.id });
	proceed(tx, b.id, side && orders ? { [side]: orders } : {});
}

export function finishEarly(tx: Tx, seat: SeatId, c: Command, force: boolean) {
	const b = tx.s.battles[c.battle];
	need(b?.phase === 'orders' && b.field, 'missing');
	const side = seat === b.att ? 'a' : seat === b.def ? 'd' : null;
	need(side || force, 'notYours');
	if (side) tx.set(`battles.${b.id}.field.quick.${side}`, c.on !== false);
	tx.log('orders', { quiet: true, battle: b.id });
	if (force) playAll(tx, b.id);
	else proceed(tx, b.id);
}

/** A player is gone for good. */
export function vacate(tx: Tx, id: string) {
	const b = tx.s.battles[id];
	const given = { ...b.field!.given };
	for (const x of ['a', 'd'] as const) if (absent(tx.s, b, x)) given[x] = -1;
	tx.set(`battles.${id}.field.given`, given);
	proceed(tx, id);
}
export { fresh as freshOrders };
