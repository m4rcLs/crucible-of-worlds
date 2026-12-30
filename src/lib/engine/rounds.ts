import { has } from './catalog.ts';
import { neighbours } from './hex.ts';
import { alive, members, people, players } from './query.ts';
import { Reject, Tx } from './tx.ts';
import type { Game, Pending, Seat, SeatId } from './types.ts';
import { perform } from './actions.ts';
import { arrive } from './battle.ts';
import { foretell, given, strike } from './director.ts';
import { dealGods, reveal } from './gods.ts';
import { layGoals } from './goals.ts';
import { pass } from './paper.ts';
import { acting, finishPart, together } from './turns.ts';
import { price } from './watch.ts';

/** Average power of the players already in the game, for late joiners (D-32). */
export function joinWaiting(tx: Tx) {
	const old = players(tx.s);
	const average = old.length ? Math.round(old.reduce((n, p) => n + p.power, 0) / old.length) : 0;
	const start = tx.s.round <= 1 ? tx.s.settings.power.start : average;
	for (const p of members(tx.s)) {
		if (p.inGame) continue;
		tx.set(`seats.${p.id}.inGame`, true);
		tx.set(`seats.${p.id}.power`, start);
	}
}

/** Separate roll for the order; ties are rolled again among those who tied. */
export function orderBy(all: Seat[], rolls: Game['rolls'], roll: (p: Seat, depth: number) => number[]): Seat[] {
	const sort = (group: Seat[], depth = 0): Seat[] => {
		if (group.length < 2 || depth > 20) return group;
		const by = new Map<number, Seat[]>();
		for (const p of group) {
			const d = roll(p, depth);
			rolls[p.id].start.push(d);
			by.set(d[0] + d[1], [...(by.get(d[0] + d[1]) ?? []), p]);
		}
		return [...by.entries()].sort((a, b) => b[0] - a[0]).flatMap(([, g]) => sort(g, depth + 1));
	};
	return sort(all);
}

export function startRound(tx: Tx) {
	const s = tx.s;
	tx.set('round', s.round + 1);
	tx.set('ageRound', s.ageRound + 1);
	if (s.round > 0) tx.set('year', s.year + s.settings.ages.years[s.age]);
	tx.set('stage', 'turns');
	joinWaiting(tx);
	const all = players(tx.s);
	const due = s.goals?.due ?? {};
	dealGods(tx);
	layGoals(tx);
	const rolls: typeof s.rolls = {};
	for (const p of all) {
		const dice = tx.roll(2);
		let power = p.power + dice[0] + dice[1] + p.low;
		if (s.settings.power.save) power = Math.min(power, Math.max(p.power, s.settings.power.save));
		const goal = due[p.id] ?? 0;
		tx.set(`seats.${p.id}.power`, power + goal);
		rolls[p.id] = { dice, bonus: p.low, ...(goal ? { goal } : {}), start: [] };
	}
	if (tx.s.goals && Object.keys(due).length) tx.set('goals.due', {});
	let order = (together(s) ? all : orderBy(all, rolls, () => tx.roll(2))).map((p) => p.id);
	if (s.settings.turns.gmFirst && s.gm && order.includes(s.gm)) order = [s.gm, ...order.filter((x) => x !== s.gm)];
	tx.set('order', order);
	tx.set('active', together(s) ? -1 : 0);
	tx.set('rolls', rolls);
	freshTurn(tx);
	tx.log('round', { rolls: Object.fromEntries(Object.entries(rolls).map(([k, r]) => [k, r])), order }, { seat: null });
	foretell(tx);
}

function freshTurn(tx: Tx) {
	if (together(tx.s)) tx.set('parts', {});
	tx.set('used', []);
	tx.set('deeds', {});
	tx.set('undo', []);
	tx.set('turnAt', tx.ctx.now);
	if (tx.s.gods) {
		tx.set('gods.turn', Array(10).fill(0));
		tx.set('gods.hexes', []);
		tx.set('gods.made', []);
	}
	if (tx.s.goals) tx.set('goals.done', false);
}

export function endTurn(
	tx: Tx,
	how: 'done' | 'skipped' | 'left' = 'done',
	id: SeatId = tx.s.order[tx.s.active],
	say?: object
) {
	if (tx.s.paper) return pass(tx, how, id);
	const p = tx.s.seats[id];
	if (p) {
		const { low, lowMax } = tx.s.settings.power;
		// What it gave against an event may come back, so it does not count as spent.
		const bonus = p.power + given(tx.s, id) <= low ? Math.min(lowMax, p.low + 1) : 0;
		tx.set(`seats.${id}.low`, bonus);
		tx.log('endTurn', { how, power: p.power, bonus, ...say }, { seat: id });
	}
	if (together(tx.s)) {
		finishPart(tx, id, p?.low ?? 0);
		if (acting(tx.s).length) return;
		tx.set('acts', []);
		freshTurn(tx);
		endRound(tx);
		return;
	}
	if (tx.s.acts.length)
		tx.set(
			'acts',
			tx.s.acts.filter((a) => a.seat !== id)
		);
	let next = tx.s.active + 1;
	while (next < tx.s.order.length && tx.s.seats[tx.s.order[next]]?.removed) next++;
	tx.set('active', next);
	freshTurn(tx);
	if (next >= tx.s.order.length) endRound(tx);
}

/** Pending actions complete in the order they were declared; attacks on the same place arrive together. */
function complete(tx: Tx) {
	const due = Object.values(tx.s.pending)
		.filter((p) => p.due <= tx.s.round)
		.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
	const done = new Set<string>();
	for (const p of due) {
		if (done.has(p.id)) continue;
		if (p.attack) {
			const together = due.filter(
				(q) => q.attack && !done.has(q.id) && q.seat === p.seat && q.action.to === p.action.to
			);
			for (const q of together) {
				done.add(q.id);
				tx.remove(`pending.${q.id}`);
			}
			arrive(tx, together);
		} else {
			done.add(p.id);
			tx.remove(`pending.${p.id}`);
			attempt(tx, p);
		}
	}
}

/** Runs a completed action on a trial basis first, so that a failure leaves no half-finished changes. */
function attempt(tx: Tx, p: Pending) {
	const { via: _via, ...action } = p.action;
	const ctx = { ...tx.ctx, seat: p.seat };
	const trial = new Tx(tx.s, ctx);
	try {
		perform(trial, p.seat, action);
	} catch (e) {
		if (!(e instanceof Reject)) throw e;
		tx.log('fail', { what: p.action.do, why: e.code, params: e.params }, { seat: p.seat });
		return;
	}
	const seat = tx.ctx.seat;
	tx.ctx.seat = p.seat;
	const from = tx.s.acts.length;
	perform(tx, p.seat, action);
	price(tx, from, p.paid ?? 0);
	tx.ctx.seat = seat;
}

function growCities(tx: Tx) {
	const { citySize, fertile, harshClimate } = tx.s.settings.rules;
	if (!citySize) return;
	for (const c of alive(tx.s.cities)) {
		if (c.level < 1 || c.level >= 3) continue;
		const terrain = tx.s.map!.terrain[c.hex];
		if (fertile && has(terrain, 'barren')) continue;
		if (harshClimate && ['drought', 'frost', 'storm'].includes(tx.s.map!.climate[c.hex])) continue;
		if (tx.s.round - c.calmSince < (fertile && has(terrain, 'fertile') ? 2 : 3)) continue;
		tx.set(`cities.${c.id}.level`, c.level + 1);
		tx.set(`cities.${c.id}.calmSince`, tx.s.round);
		tx.log('grow', { name: c.name, level: c.level + 1, hex: c.hex, ref: { t: 'city', id: c.id } }, { seat: null });
	}
}

function spreadLand(tx: Tx) {
	if (!tx.s.settings.rules.spread || tx.s.round % 3 !== 0) return;
	const m = tx.s.map!;
	const from = m.align.map((v, i) => [v, i]).filter(([v]) => Math.abs(v) >= 3);
	const hexes: number[] = [];
	for (const [v, i] of from) {
		const near = neighbours(m, i);
		const to = near[Math.floor(tx.random() * near.length)];
		tx.set(`map.align.${to}`, tx.s.map!.align[to] + Math.sign(v));
		hexes.push(to);
	}
	if (hexes.length) tx.log('spread', { count: hexes.length, hex: hexes[0], hexes }, { seat: null });
}

function endRound(tx: Tx) {
	tx.set('stage', 'battles');
	strike(tx);
	for (const v of Object.values(tx.s.avatars)) {
		const kept = v.marks.filter((m) => !m.until || m.until > tx.s.round);
		if (kept.length !== v.marks.length) tx.set(`avatars.${v.id}.marks`, kept);
	}
	for (const v of Object.values(tx.s.votes))
		if ((v.subject.k === 'align' || v.subject.k === 'object') && v.round < tx.s.round - 1) tx.remove(`votes.${v.id}`);
	complete(tx);
	growCities(tx);
	spreadLand(tx);
	if (!Object.keys(tx.s.battles).length) finishRound(tx);
}

/** Age change or end of the game if the players want it, then the next round. */
export function finishRound(tx: Tx) {
	const s = tx.s;
	if (s.phase !== 'playing') return;
	const all = people(s).filter((p) => p.inGame);
	const wish = s.ageWish.filter((x) => all.some((p) => p.id === x)).length;
	const { min, free } = s.settings.ages;
	const enough = s.ageRound >= free[s.age] ? wish >= 1 : s.ageRound >= min[s.age] && wish > all.length / 2;
	if (enough) {
		tx.set('ageWish', []);
		reveal(tx);
		if (s.age >= 2) {
			tx.set('phase', 'finished');
			tx.log('end', {}, { seat: null });
			return;
		}
		tx.set('age', s.age + 1);
		tx.set('ageRound', 0);
		tx.log('age', { age: s.age + 1 }, { seat: null });
	}
	startRound(tx);
}
