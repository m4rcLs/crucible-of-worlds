import { alive, cityAt, leaning, livingAvatars, players, trait } from './query.ts';
import { distance, neighbours } from './hex.ts';
import { cost, eraseCost } from './cost.ts';
import { need, Tx } from './tx.ts';
import type { Army, Avatar, Battle, Condition, Game, Mod, Pending, SeatId } from './types.ts';
import { carried, erase, levelUp, moveArtifact, ruin, slay, suggest, text } from './actions.ts';
import { finishRound } from './rounds.ts';
import { guessDrill } from './field.ts';
import { drawUp, freshOrders, proceed } from './war.ts';

type Draft = Omit<Mod, 'id' | 'on' | 'fixed' | 'by' | 'note'> & { note?: string };

const list = (mods: Draft[]): Mod[] => mods.map((m, id) => ({ note: '', ...m, id, on: true, fixed: false, by: null }));

/** Bonuses the app can derive from the world. Players can change them before the dice are rolled. */
function armyMods(s: Game, b: Battle): Mod[] {
	const out: Draft[] = [];
	const hex = b.hex;
	const terrain = s.map!.terrain[hex];
	const rules = s.settings.rules;
	const field = b.kind === 'field';
	const side = (which: 'a' | 'd', army: Army) => {
		const known = [...(s.races[army.race]?.advances ?? []), ...(s.cities[army.home]?.advances ?? [])];
		for (const v of known) {
			// With orders, such knowledge brings better troops instead.
			if (v.military && !(field && (v.drill ?? guessDrill(v.name))))
				out.push({ side: which, key: 'advance', value: 1, note: v.name });
			if (v.terrain === terrain) out.push({ side: which, key: 'suits', value: 1, note: v.name });
		}
		const fought = b.fought[army.id] ?? 0;
		if (fought && s.settings.battle.tired)
			out.push({ side: which, key: 'tired', value: -fought * s.settings.battle.tired });
		if (rules.homeGround && s.map!.terrain[s.races[army.race]?.home ?? 0] === terrain)
			out.push({ side: which, key: 'home', value: 1 });
		const ground = s.map!.align[hex];
		const mind = leaning(army.align);
		if (rules.tainted && Math.abs(ground) >= 2 && mind !== 'neutral')
			out.push({ side: which, key: 'tainted', value: (mind === 'chaotic') === ground < 0 ? 1 : -1 });
		const leader = army.leader ? s.avatars[army.leader] : undefined;
		if (leader?.alive && rules.avatars) {
			for (const q of leader.strengths)
				if (q.when.on === 'lead') out.push({ side: which, key: 'leader', value: 1, note: `${leader.name}: ${q.name}` });
			if (rules.clash && leaning(leader.align) !== 'neutral' && mind !== 'neutral' && leaning(leader.align) !== mind)
				out.push({ side: which, key: 'clash', value: -1, note: leader.name });
		}
	};
	const att = s.armies[b.a[0]];
	for (const x of field ? b.a : b.a.slice(0, 1)) side('a', s.armies[x]);
	for (const x of field ? b.d : b.d.slice(0, 1)) side('d', s.armies[x]);
	if (trait(s, hex, 'high') && !trait(s, att.hex, 'high')) out.push({ side: 'd', key: 'high', value: 1 });
	const city = b.city ? s.cities[b.city] : undefined;
	if (city?.buildings.some((x) => x.kind === 'wall')) out.push({ side: 'd', key: 'wall', value: 1, note: city.name });
	if ((rules.cover || field) && trait(s, hex, 'cover')) out.push({ side: 'd', key: 'cover', value: 1 });
	// Several armies of one people share what they know.
	const same = (x: Draft, y: Draft) => x.side === y.side && x.key === y.key && x.note === y.note;
	return list(out.filter((x, i) => out.findIndex((y) => same(x, y)) === i));
}

function applies(s: Game, when: Condition, me: Avatar, foe: Avatar, attacks: boolean, hex: number): boolean {
	switch (when.on) {
		case 'always':
			return true;
		case 'attack':
			return attacks;
		case 'defence':
			return !attacks;
		case 'lead':
			return alive(s.armies).some((m) => m.leader === me.id && m.state === 'ready');
		case 'form':
			return foe.form === when.is;
		case 'calling':
			return foe.calling === when.is;
		case 'terrain':
			return s.map!.terrain[hex] === when.is;
		case 'climate':
			return s.map!.climate[hex] === when.is;
	}
}

export function duelMods(s: Game, b: Battle): Mod[] {
	const out: Draft[] = [];
	const [att, def] = [s.avatars[b.a[0]], s.avatars[b.d[0]]];
	const armies = (v: Avatar) => alive(s.armies).some((m) => m.by === v.by && m.hex === b.hex && m.state === 'ready');
	for (const [side, me, foe] of [
		['a', att, def],
		['d', def, att]
	] as const) {
		const check = (when: Condition) => applies(s, when, me, foe, side === 'a', b.hex);
		for (const q of me.strengths) if (check(q.when)) out.push({ side, key: 'strength', value: 1, note: q.name });
		for (const q of me.weaknesses) if (check(q.when)) out.push({ side, key: 'weakness', value: -1, note: q.name });
		for (const m of me.marks) out.push({ side, key: m.good ? 'boon' : 'bane', value: m.good ? 1 : -1, note: m.name });
		for (const x of carried(s, me.id))
			if (x.equipped && check(x.when)) out.push({ side, key: 'artifact', value: x.bonus, note: x.name });
		if (armies(me) && !armies(foe)) out.push({ side, key: 'support', value: 1 });
		const ground = s.map!.align[b.hex];
		const mind = leaning(me.align);
		if (s.settings.rules.tainted && Math.abs(ground) >= 2 && mind !== 'neutral')
			out.push({ side, key: 'tainted', value: (mind === 'chaotic') === ground < 0 ? 1 : -1 });
	}
	return list(out);
}

export function sum(s: Game, b: Battle, side: 'a' | 'd'): number {
	const n = b.mods.filter((m) => m.on && m.side === side).reduce((t, m) => t + m.value, 0);
	const max = b.kind === 'duel' ? 5 : s.settings.battle.maxBonus;
	return max ? Math.max(-max, Math.min(max, n)) : n;
}

export const gone = (s: Game, seat: SeatId) => !s.seats[seat] || s.seats[seat].removed;

function open(tx: Tx, b: Omit<Battle, 'mods' | 'ok' | 'phase' | 'winner' | 'margin' | 'losers' | 'id'>) {
	const id = tx.id('b');
	const battle: Battle = {
		...b,
		id,
		mods: [],
		ok: { a: false, d: false },
		phase: 'bonuses',
		winner: null,
		margin: 0,
		losers: []
	};
	tx.set(`battles.${id}`, battle);
	pairing(tx, id);
	if (b.kind === 'field' && b.d.length) drawUp(tx, id);
	return id;
}

/** Sets up the bonuses for the next pairing. A side nobody plays agrees by itself. */
function pairing(tx: Tx, id: string) {
	const b = tx.s.battles[id];
	if (!b.d.length) return;
	tx.set(`battles.${id}.mods`, b.kind === 'duel' ? duelMods(tx.s, b) : armyMods(tx.s, b));
	const same = b.att === b.def;
	tx.set(`battles.${id}.ok`, { a: gone(tx.s, b.att), d: same || gone(tx.s, b.def) });
}

export function startDuel(tx: Tx, seat: SeatId, a: Avatar, d: Avatar): string {
	return open(tx, { kind: 'duel', hex: d.hex, att: seat, def: d.by, a: [a.id], d: [d.id], city: null, fought: {} });
}

/** Attacks that arrive together at the same place form one battle. */
export function arrive(tx: Tx, attacks: Pending[]) {
	const s = tx.s;
	const seat = attacks[0].seat;
	const hex = attacks[0].action.to as number;
	const armies = attacks.map((p) => s.armies[p.action.army]).filter((m) => m && !m.gone && m.state === 'ready');
	if (!armies.length) {
		tx.log('fail', { what: 'attack', why: 'scattered', hex }, { seat });
		return;
	}
	const races = new Set(armies.map((m) => m.race));
	const foes = alive(s.armies).filter(
		(m) => m.hex === hex && m.state === 'ready' && !armies.includes(m) && !(races.has(m.race) && m.by === seat)
	);
	const city = cityAt(s, hex);
	const prey = city && city.level > 0 && !races.has(city.race) ? city : undefined;
	if (!foes.length && !prey) {
		for (const m of armies) tx.set(`armies.${m.id}.hex`, hex);
		tx.log('attackEmpty', { names: armies.map((m) => m.name), hex }, { seat });
		return;
	}
	const def = foes[0]?.by ?? prey!.by;
	const id = open(tx, {
		kind: s.settings.rules.orders ? 'field' : 'quick',
		hex,
		att: seat,
		def,
		a: armies.map((m) => m.id),
		d: foes.map((m) => m.id),
		city: prey?.id ?? null,
		fought: {}
	});
	tx.log(
		'battle',
		{ names: armies.map((m) => m.name), foes: foes.map((m) => m.name), city: prey?.name, hex, battle: id },
		{ seat }
	);
	if (!foes.length) toChoice(tx, id, 'a');
	else if (tx.s.battles[id].kind === 'field') proceed(tx, id);
	else tryRoll(tx, id);
}

export function toChoice(tx: Tx, id: string, winner: 'a' | 'd') {
	tx.set(`battles.${id}.phase`, 'choice');
	tx.set(`battles.${id}.winner`, winner);
	const b = tx.s.battles[id];
	const seat = winner === 'a' ? b.att : b.def;
	const price = eraseCost(tx.s, 'army', null).value;
	const nothing =
		b.kind !== 'duel' && !(winner === 'a' && b.city) && (!b.losers.length || (tx.s.seats[seat]?.power ?? 0) < price);
	if (nothing || gone(tx.s, seat)) conclude(tx, id, {});
}

/** Rolls as soon as both sides accept the bonuses. */
export function tryRoll(tx: Tx, id: string) {
	const b = tx.s.battles[id];
	if (!b || b.phase !== 'bonuses' || !b.ok.a || !b.ok.d) return;
	if (b.kind === 'duel') return rollDuel(tx, b);
	const [att, def] = [tx.s.armies[b.a[0]], tx.s.armies[b.d[0]]];
	const [ma, md] = [sum(tx.s, b, 'a'), sum(tx.s, b, 'd')];
	let da = tx.roll(2);
	let dd = tx.roll(2);
	const value = (d: number[], m: number) => d.reduce((x, y) => x + y, 0) + m;
	const reroll = !tx.s.settings.battle.defenderTies || (tx.s.settings.rules.fog && tx.s.map!.climate[b.hex] === 'fog');
	let guard = 0;
	while (reroll && value(da, ma) === value(dd, md) && guard++ < 50) {
		da = tx.roll(2);
		dd = tx.roll(2);
	}
	const won = value(da, ma) > value(dd, md);
	const loser = won ? def : att;
	const winner = won ? att : def;
	tx.set(`armies.${loser.id}.state`, 'scattered');
	tx.set(`battles.${id}.fought`, {
		...b.fought,
		[att.id]: (b.fought[att.id] ?? 0) + 1,
		[def.id]: (b.fought[def.id] ?? 0) + 1
	});
	tx.set(`battles.${id}.losers`, [...b.losers, loser.id]);
	tx.set(`battles.${id}.${won ? 'd' : 'a'}`, (won ? b.d : b.a).slice(1));
	tx.log('clash', {
		a: att.name,
		d: def.name,
		da,
		dd,
		ma,
		md,
		won: winner.name,
		mods: b.mods.filter((m) => m.on).map(({ side, key, value, note }) => ({ side, key, value, note })),
		hex: b.hex,
		ref: { t: 'army', id: winner.id }
	});
	if (winner.leader) levelUp(tx, winner.leader);
	const now = tx.s.battles[id];
	if (!now.a.length || !now.d.length) toChoice(tx, id, now.a.length ? 'a' : 'd');
	else pairing(tx, id);
}

function rollDuel(tx: Tx, b: Battle) {
	const [a, d] = [tx.s.avatars[b.a[0]], tx.s.avatars[b.d[0]]];
	const [ma, md] = [sum(tx.s, b, 'a'), sum(tx.s, b, 'd')];
	const da = tx.roll(3);
	const dd = tx.roll(3);
	const value = (x: number[], n: number) => x.reduce((p, q) => p + q, 0) + n;
	const diff = value(da, a.level + ma) - value(dd, d.level + md);
	const won = diff > 0;
	const [winner, loser] = won ? [a, d] : [d, a];
	tx.set(`battles.${b.id}.margin`, Math.abs(diff));
	tx.set(`battles.${b.id}.losers`, [loser.id]);
	tx.log('duel', {
		a: a.name,
		d: d.name,
		da,
		dd,
		la: a.level,
		ld: d.level,
		ma,
		md,
		won: winner.name,
		lost: loser.name,
		margin: Math.abs(diff),
		mods: b.mods.filter((m) => m.on).map(({ side, key, value, note }) => ({ side, key, value, note })),
		hex: b.hex,
		ref: { t: 'avatar', id: winner.id }
	});
	levelUp(tx, winner.id);
	if (Math.abs(diff) < 3) {
		tx.set(`battles.${b.id}.winner`, won ? 'a' : 'd');
		retreat(tx, loser.id);
		close(tx, b.id);
	} else {
		tx.set(`battles.${b.id}.phase`, 'choice');
		tx.set(`battles.${b.id}.winner`, won ? 'a' : 'd');
		if (gone(tx.s, won ? b.att : b.def)) conclude(tx, b.id, {});
	}
}

/** Driven off to a neighbouring hex, if possible one that can be entered. */
export function retreat(tx: Tx, id: string) {
	const v = tx.s.avatars[id];
	const near = neighbours(tx.s.map!, v.hex);
	const good = near.filter((h) => !trait(tx.s, h, 'impassable') && !trait(tx.s, h, 'water'));
	const pick = good.length ? good : near;
	if (!pick.length) return;
	const to = pick[Math.floor(tx.random() * pick.length)];
	tx.set(`avatars.${id}.hex`, to);
	for (const m of alive(tx.s.armies)) if (m.leader === id) tx.set(`armies.${m.id}.leader`, null);
	tx.log('retreat', { name: v.name, hex: to, ref: { t: 'avatar', id } }, { seat: null });
}

function close(tx: Tx, id: string) {
	tx.remove(`battles.${id}`);
	for (const v of Object.values(tx.s.votes))
		if (v.subject.k === 'bonus' && v.subject.battle === id) tx.remove(`votes.${v.id}`);
	if (tx.s.stage === 'battles' && !Object.keys(tx.s.battles).length) finishRound(tx);
}

/** What the winner decides. Without a decision the loser gets off lightly. */
export function conclude(tx: Tx, id: string, c: Record<string, any>) {
	const s = tx.s;
	const b = s.battles[id];
	const seat = b.winner === 'a' ? b.att : b.def;
	if (b.kind === 'duel') {
		const [winner, loser] = [s.avatars[(b.winner === 'a' ? b.a : b.d)[0]], s.avatars[b.losers[0]]];
		const fate = ['wound', 'slay'].includes(c.fate) ? (c.fate as string) : 'spare';
		const loot = carried(s, loser.id);
		const wanted = fate === 'slay' ? loot : loot.filter((x) => x.id === c.artifact).slice(0, 1);
		for (const x of wanted) moveArtifact(tx, x.id, { t: 'avatar', id: winner.id }, 'won', winner.name);
		if (fate === 'slay') slay(tx, loser.id);
		if (fate === 'wound')
			tx.set(`avatars.${loser.id}.marks`, [
				...loser.marks,
				{ name: s.lang === 'de' ? 'Wunde' : 'Wound', good: false, until: s.round + 2 }
			]);
		tx.log(
			'fate',
			{
				name: loser.name,
				winner: winner.name,
				fate,
				loot: wanted.map((x) => x.name),
				hex: b.hex,
				ref: { t: 'avatar', id: loser.id }
			},
			{ seat }
		);
		if (fate !== 'slay') retreat(tx, loser.id);
		if (fate === 'spare' && !gone(s, seat)) suggest(tx, { t: 'avatar', id: winner.id }, 1, 'mercy');
		return close(tx, id);
	}
	const destroy = (Array.isArray(c.destroy) ? c.destroy : []).filter((x: string) => b.losers.includes(x));
	const city = b.winner === 'a' && b.city ? s.cities[b.city] : undefined;
	const fate = city ? (['ruin', 'erase', 'leave'].includes(c.city) ? (c.city as string) : 'occupy') : null;
	const price =
		destroy.length * eraseCost(s, 'army', null).value + (fate === 'erase' ? eraseCost(s, 'city', city).value : 0);
	const power = s.seats[seat]?.power ?? 0;
	need(power >= price, 'power', { need: price, have: power });
	if (price) tx.set(`seats.${seat}.power`, power - price);
	const names = destroy.map((x: string) => s.armies[x].name);
	for (const x of destroy) erase(tx, { t: 'army', id: x });
	if (b.winner === 'a') {
		for (const x of b.a) {
			tx.set(`armies.${x}.hex`, b.hex);
			const leader = s.armies[x].leader;
			if (leader && s.avatars[leader]?.alive) tx.set(`avatars.${leader}.hex`, b.hex);
		}
	}
	const race = s.armies[b.a[0] ?? '']?.race;
	if (city && fate === 'occupy' && race) {
		tx.set(`cities.${city.id}.race`, race);
		tx.set(`cities.${city.id}.by`, seat);
		tx.set(`cities.${city.id}.calmSince`, s.round);
		if (s.settings.rules.citySize) tx.set(`cities.${city.id}.level`, Math.max(1, city.level - 1));
		tx.set(`map.owner.${city.hex}`, race);
	}
	if (city && fate === 'ruin') ruin(tx, city);
	if (city && fate === 'erase') erase(tx, { t: 'city', id: city.id });
	const loot = city ? alive(tx.s.artifacts).filter((x) => x.place.t === 'city' && x.place.id === city.id) : [];
	const hero = b.a.map((x) => s.armies[x].leader).find((x) => x && s.avatars[x]?.alive);
	if (hero) for (const x of loot) moveArtifact(tx, x.id, { t: 'avatar', id: hero }, 'won', s.avatars[hero].name);
	tx.log(
		'outcome',
		{
			winner: b.winner,
			city: city?.name,
			fate,
			destroyed: names,
			hex: b.hex,
			ref: city ? { t: 'city', id: city.id } : undefined
		},
		{ seat }
	);
	if (race && (fate === 'ruin' || fate === 'erase')) suggest(tx, { t: 'race', id: race }, -1, 'ruin');
	close(tx, id);
}

/** Changes a bonus. The other side then has to agree again. */
export function changeMod(tx: Tx, seat: SeatId, c: Record<string, any>) {
	const b = tx.s.battles[c.battle];
	// With orders, the reasons are settled before the first ones are given.
	need(b && (b.phase === 'bonuses' || b.field?.round === 1) && b.phase !== 'choice', 'missing');
	need(seat === b.att || seat === b.def || seat === tx.s.gm, 'notYours');
	if (c.add) {
		const value = Math.max(-5, Math.min(5, Math.round(Number(c.add.value)) || 0));
		const note = text(c.add.note, 80);
		need(value && note && (c.add.side === 'a' || c.add.side === 'd') && b.mods.length < 40, 'bad');
		const mod: Mod = {
			id: Math.max(-1, ...b.mods.map((m) => m.id)) + 1,
			side: c.add.side,
			key: 'custom',
			value,
			note,
			on: true,
			fixed: false,
			by: seat
		};
		tx.set(`battles.${b.id}.mods`, [...b.mods, mod]);
	} else {
		const i = b.mods.findIndex((m) => m.id === c.mod);
		need(i >= 0 && !b.mods[i].fixed, 'missing');
		tx.set(`battles.${b.id}.mods.${i}.on`, !b.mods[i].on);
		tx.set(`battles.${b.id}.mods.${i}.by`, seat);
	}
	if (b.field) {
		tx.set(`battles.${b.id}.field.given`, freshOrders(tx.s, b));
		tx.log('bonuses', { battle: b.id, hex: b.hex, quiet: true });
		return;
	}
	const lone = (x: SeatId) => gone(tx.s, x) || b.att === b.def;
	tx.set(`battles.${b.id}.ok`, {
		a: seat === b.att && b.att !== b.def ? true : gone(tx.s, b.att),
		d: (seat === b.def && b.att !== b.def) || lone(b.def)
	});
	tx.log('bonuses', { battle: b.id, hex: b.hex, quiet: true });
	tryRoll(tx, b.id);
}

export { cost, distance, livingAvatars, players };
