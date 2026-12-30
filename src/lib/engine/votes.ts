import { climates, has, kinds, presetKinds, presets, terrains, type Preset } from './catalog.ts';
import { find, people, TABLE } from './query.ts';
import { cleanSetting, isSize, linked } from './settings.ts';
import { need, Tx } from './tx.ts';
import type { SeatId, Subject, Vote } from './types.ts';
import { endTurn, startRound } from './rounds.ts';
import { tryRoll } from './battle.ts';
import { acting, together } from './turns.ts';

const setup = new Set(['preset', 'kind', 'terrain', 'climate', 'landPreset', 'default']);
/** Here players can want different things. Each picks one, and the most wanted wins. */
const polls = new Set(['preset', 'kind', 'landPreset', 'default']);
const all = new Set(['setting', 'paletteAdd', 'paletteRemove', 'paletteKeep']);

/** With a GM the GM decides alone. Skipping an absent player and electing a host stay with the group. */
function voters(tx: Tx, subject: Subject, by: SeatId | null): SeatId[] {
	const s = tx.s;
	const here = people(s).map((x) => x.id);
	if (by && (by === s.host || by === s.gm) && onlyNpcs(tx, subject)) return [by];
	if (subject.k === 'skip' || subject.k === 'host')
		return here.filter((x) => x !== subject.seat || subject.k === 'host');
	if (subject.k === 'paletteKeep' || subject.k === 'reopen') return here;
	if (s.gm && here.includes(s.gm)) return [s.gm];
	return here;
}

/** What only NPC gods have done, the lead takes back alone, as long as the round has not ended. */
function onlyNpcs(tx: Tx, x: Subject): boolean {
	if (x.k !== 'object' && x.k !== 'rollback') return false;
	const e = tx.ctx.entry?.(x.seq);
	return !!e && !e.round && !!e.seats?.length && e.seats.every((id) => tx.s.seats[id]?.npc);
}

function check(tx: Tx, x: Subject) {
	const s = tx.s;
	switch (x.k) {
		case 'preset':
			return need(presets.includes(x.preset as Preset), 'bad');
		case 'kind':
			return need(kinds.includes(x.kind) && ['ok', 'extra', 'no'].includes(x.state), 'bad');
		case 'terrain':
			need(terrains.includes(x.id) && typeof x.on === 'boolean', 'bad');
			return need(x.on || s.lands.terrain !== x.id, 'isDefault');
		case 'climate':
			need(climates.includes(x.id) && typeof x.on === 'boolean', 'bad');
			return need(x.on || s.lands.climate !== x.id, 'isDefault');
		case 'landPreset':
			return need(x.preset === 'all' || x.preset === 'real', 'bad');
		case 'default':
			need(!x.terrain !== !x.climate, 'bad');
			need(!x.terrain || s.lands.terrains[x.terrain], 'terrainForbidden', { terrain: x.terrain });
			return need(!x.climate || s.lands.climates[x.climate], 'climateForbidden', { climate: x.climate });
		case 'setting':
			need(!isSize(x.path) && x.path !== 'turns.together', 'bad');
			return need(cleanSetting(x.path, x.value) !== undefined, 'bad');
		case 'skip':
			return need(acting(s).includes(x.seat), 'notTheirTurn');
		case 'host':
			return need(s.seats[x.seat] && !s.seats[x.seat].removed && !s.seats[x.seat].npc && s.host !== x.seat, 'bad');
		case 'reopen':
			return need(s.phase === 'finished', 'bad');
		case 'object':
		case 'rollback':
			need(Number.isInteger(x.seq) && x.seq >= s.startSeq && x.seq < tx.ctx.seq, 'tooOld');
			return need(!tx.ctx.isStart || tx.ctx.isStart(x.seq), 'tooOld');
		case 'bonus': {
			const b = s.battles[x.battle];
			return need(b?.phase === 'bonuses' && b.mods.some((m) => m.id === x.mod && !m.fixed), 'missing');
		}
		case 'paletteRemove':
		case 'paletteKeep':
			return need(
				s.palette.entries.some((e) => e.id === x.id),
				'missing'
			);
		case 'paletteAdd':
			return need(x.text && s.palette.entries.length < 100, 'bad');
	}
}

const same = (a: Subject, b: Subject) => {
	const key = (x: any) =>
		JSON.stringify([x.k, x.kind, x.id, x.seat, x.path, x.seq, x.battle, x.mod, x.text, x.target?.id, !!x.terrain]);
	return key(a) === key(b);
};
/** What exactly is wanted, where several things can be proposed. */
const wish = (x: any) => x.terrain ?? x.climate ?? x.state ?? x.preset;
export const options = (v: Vote): Subject[] => (polls.has(v.subject.k) ? (v.options ?? [v.subject]) : []);
/** Number of the option somebody chose, or -1 if everything should stay as it is. */
export const chosen = (v: Vote, seat: SeatId): number | undefined => {
	const b = v.ballots[seat];
	return typeof b === 'boolean' ? (b ? 0 : -1) : b;
};

/** Opens a vote. If the proposer alone decides, it takes effect at once. */
export function openVote(tx: Tx, subject: Subject, by: SeatId | null) {
	check(tx, subject);
	if (subject.k === 'object' || subject.k === 'rollback')
		subject = { ...subject, entry: tx.ctx.entry?.(subject.seq)?.what ?? null };
	const old = Object.values(tx.s.votes).find((v) => same(v.subject, subject));
	if (old) {
		// A suggestion by the app never gets in the way of an open one.
		if (!by) return;
		if (polls.has(subject.k)) {
			const list = options(old);
			let i = list.findIndex((x) => wish(x) === wish(subject));
			if (i < 0) {
				i = list.length;
				tx.set(`votes.${old.id}.options`, [...list, subject]);
			}
			// With a tie the others may still come round, so a proposal alone never tosses the coin.
			if (old.eligible.includes(by)) return choose(tx, tx.s.votes[old.id], options(tx.s.votes[old.id]), by, i, false);
			tx.log('voteOpen', { subject, vote: old.id, quiet: true }, { seat: by });
			return;
		}
		// Whoever objects to the same thing agrees, even with another reason.
		if ((subject.k === 'object' || subject.k === 'rollback') && old.eligible.includes(by))
			return cast(tx, old.id, by, true);
		// Proposing something else on the same matter replaces the earlier proposal.
		if (JSON.stringify(old.subject) === JSON.stringify(subject)) return cast(tx, old.id, by, true);
		tx.remove(`votes.${old.id}`);
	}
	if (!by && Object.keys(tx.s.votes).length >= 40) return;
	need(Object.keys(tx.s.votes).length < 60, 'full');
	const id = tx.id('w');
	const vote: Vote = {
		id,
		subject,
		...(polls.has(subject.k) ? { options: [subject] } : {}),
		by,
		eligible: voters(tx, subject, by),
		ballots: {},
		unanimous: all.has(subject.k),
		round: tx.s.round
	};
	tx.set(`votes.${id}`, vote);
	if (by && vote.eligible.includes(by)) return cast(tx, id, by, true);
	tx.log('voteOpen', { subject, vote: id, quiet: setup.has(subject.k) }, { seat: by });
}

export function cast(tx: Tx, id: string, seat: SeatId, yes: boolean | number) {
	const v = tx.s.votes[id];
	need(v, 'missing');
	need(v.eligible.includes(seat), 'notEligible');
	const list = options(v);
	if (list.length) return choose(tx, v, list, seat, yes);
	tx.set(`votes.${id}.ballots.${seat}`, yes === true);
	const now = tx.s.votes[id];
	const n = now.eligible.length;
	const pro = now.eligible.filter((x) => now.ballots[x] === true).length;
	const con = now.eligible.filter((x) => now.ballots[x] === false).length;
	let result: boolean | null = null;
	let coin = false;
	if (v.unanimous) result = con ? false : pro === n ? true : null;
	else if (pro > n / 2) result = true;
	else if (con > n / 2) result = false;
	else if (pro + con === n) {
		// A tie is settled by a coin that everyone sees (D-45).
		coin = true;
		result = tx.random() < 0.5;
	}
	if (result === null) {
		tx.log('ballot', { vote: id, quiet: true }, { seat });
		return;
	}
	tx.remove(`votes.${id}`);
	tx.log('voteEnd', {
		subject: v.subject,
		yes: result,
		pro,
		con,
		coin,
		quiet: setup.has(v.subject.k) || (n === 1 && v.subject.k !== 'setting')
	});
	if (result) apply(tx, v.subject, v.by);
	else if (v.subject.k === 'paletteKeep') dropEntry(tx, v.subject.id);
	else if (v.subject.k === 'bonus') bonus(tx, v.subject, !v.subject.on);
}

/** One of several proposals. More than half decide at once; when all have chosen, the most wanted wins. */
function choose(tx: Tx, v: Vote, list: Subject[], seat: SeatId, pick: boolean | number, toss = true) {
	const i = typeof pick === 'number' ? pick : pick ? 0 : -1;
	need(Number.isInteger(i) && i >= -1 && i < list.length, 'bad');
	tx.set(`votes.${v.id}.ballots.${seat}`, i < 0 ? false : i);
	const now = tx.s.votes[v.id];
	const n = now.eligible.length;
	const given = now.eligible.map((x) => chosen(now, x)).filter((x) => x !== undefined);
	const count = (o: number) => given.filter((x) => x === o).length;
	const all = [-1, ...list.keys()];
	let win = all.find((o) => count(o) > n / 2);
	let coin = false;
	if (win === undefined && given.length === n) {
		const top = Math.max(...all.map(count));
		const first = all.filter((o) => count(o) === top);
		// A tie is settled by a coin that everyone sees (D-45).
		coin = first.length > 1;
		if (!coin) win = first[0];
		else if (toss) win = first[Math.floor(tx.random() * first.length)];
	}
	if (win === undefined) {
		tx.log('ballot', { vote: v.id, quiet: true }, { seat });
		return;
	}
	const pro = win < 0 ? 0 : count(win);
	tx.remove(`votes.${v.id}`);
	const subject = win < 0 ? v.subject : list[win];
	tx.log('voteEnd', { subject, yes: win >= 0, pro, con: given.length - pro, coin, quiet: true });
	if (win >= 0) apply(tx, subject, v.by);
}

function dropEntry(tx: Tx, id: string) {
	const gone = tx.s.palette.entries.find((e) => e.id === id);
	tx.set(
		'palette.entries',
		tx.s.palette.entries.filter((e) => e.id !== id)
	);
	if (gone) tx.log('paletteDrop', { text: gone.text, list: gone.list });
}

function bonus(tx: Tx, x: Extract<Subject, { k: 'bonus' }>, on: boolean) {
	const b = tx.s.battles[x.battle];
	const i = b?.mods.findIndex((m) => m.id === x.mod) ?? -1;
	if (i < 0) return;
	tx.set(`battles.${b.id}.mods.${i}.on`, on);
	tx.set(`battles.${b.id}.mods.${i}.fixed`, true);
	tryRoll(tx, b.id);
}

/** Takes back everything from this command on. The state itself is rebuilt from the history. */
export function takeBack(tx: Tx, from: number, why: string, reason = '', by: SeatId | null = tx.ctx.seat) {
	// The time of the others does not start again when one player undoes something.
	if (why !== 'self' || !together(tx.s)) tx.set('turnAt', tx.ctx.now);
	// Undoing something oneself is no news. What the group takes back stays in the chronicle.
	const told = why === 'self' ? { quiet: true } : tx.ctx.entry?.(from);
	const e = tx.log('undo', { from, why, reason, ...told }, { seat: by });
	need(e.seq > from, 'tooOld');
}

function apply(tx: Tx, x: Subject, by: SeatId | null) {
	const s = tx.s;
	switch (x.k) {
		case 'preset':
			tx.set('raceList', { preset: x.preset, any: x.preset === 'anything', kinds: presetKinds(x.preset as Preset) });
			break;
		case 'kind':
			tx.set(`raceList.kinds.${x.kind}`, x.state);
			tx.set('raceList.preset', 'own');
			tx.set('raceList.any', false);
			break;
		case 'terrain':
			tx.set(`lands.terrains.${x.id}`, x.on);
			break;
		case 'climate':
			tx.set(`lands.climates.${x.id}`, x.on);
			break;
		case 'landPreset':
			for (const t of terrains)
				tx.set(`lands.terrains.${t}`, x.preset === 'all' || !has(t, 'fantasy') || s.lands.terrain === t);
			break;
		case 'default':
			// It may have been taken off the list in the meantime.
			if (x.terrain ? !s.lands.terrains[x.terrain] : !s.lands.climates[x.climate!]) break;
			if (x.terrain) tx.set('lands.terrain', x.terrain);
			if (x.climate) tx.set('lands.climate', x.climate);
			break;
		case 'setting':
			tx.set(`settings.${x.path}`, cleanSetting(x.path, x.value));
			tx.set('settings', linked(tx.s.settings));
			tx.log('setting', { path: x.path, value: x.value });
			break;
		case 'paletteAdd': {
			const id = tx.id('e');
			tx.set('palette.entries', [...s.palette.entries, { id, list: x.list, text: x.text, by: tx.ctx.seat }]);
			tx.log('paletteAdd', { text: x.text, list: x.list });
			break;
		}
		case 'paletteRemove':
			dropEntry(tx, x.id);
			break;
		case 'skip':
			if (acting(s).includes(x.seat)) endTurn(tx, 'skipped', x.seat);
			break;
		case 'host':
			tx.set('host', x.seat);
			tx.log('host', { name: s.seats[x.seat].name }, { keep: true });
			break;
		case 'reopen':
			tx.set('phase', 'playing');
			if (s.epilogue) tx.set('epilogue', null);
			tx.log('reopen');
			startRound(tx);
			break;
		case 'align': {
			const thing = find(s, x.target);
			if (!thing || thing.gone) break;
			tx.set(`${TABLE[x.target.t]}.${x.target.id}.align`, thing.align + x.dir);
			tx.log(
				'alignFree',
				{ name: thing.name, dir: x.dir, why: x.why, ref: x.target, hex: thing.hex ?? thing.home },
				{ seat: null }
			);
			break;
		}
		case 'bonus':
			bonus(tx, x, x.on);
			break;
		case 'object':
			takeBack(tx, x.seq, 'object', x.reason, by);
			break;
		case 'rollback':
			takeBack(tx, x.seq, 'rollback', x.reason, by);
			break;
	}
}

/** Somebody left: open votes no longer wait for them. */
export function recount(tx: Tx, seat: SeatId) {
	for (const v of Object.values(tx.s.votes)) {
		if (!v.eligible.includes(seat)) continue;
		const rest = v.eligible.filter((x) => x !== seat);
		if (!rest.length) {
			tx.remove(`votes.${v.id}`);
			continue;
		}
		tx.set(`votes.${v.id}.eligible`, rest);
		const voted = rest.find((x) => v.ballots[x] !== undefined);
		if (voted) cast(tx, v.id, voted, v.ballots[voted]);
	}
}
