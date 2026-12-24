import { climates, has, kinds, presetKinds, presets, terrains, type Preset } from './catalog.ts';
import { find, members, TABLE } from './query.ts';
import { cleanSetting, linked } from './settings.ts';
import { need, Tx } from './tx.ts';
import type { SeatId, Subject, Vote } from './types.ts';
import { endTurn, startRound } from './rounds.ts';
import { tryRoll } from './battle.ts';

const setup = new Set(['preset', 'kind', 'terrain', 'climate', 'landPreset', 'default']);
const all = new Set(['setting', 'paletteAdd', 'paletteRemove', 'paletteKeep']);

/** With a GM the GM decides alone. Skipping an absent player and electing a host stay with the group. */
function voters(tx: Tx, subject: Subject): SeatId[] {
	const s = tx.s;
	const here = members(s).map((x) => x.id);
	if (subject.k === 'skip' || subject.k === 'host')
		return here.filter((x) => x !== subject.seat || subject.k === 'host');
	if (subject.k === 'paletteKeep' || subject.k === 'reopen') return here;
	if (s.gm && here.includes(s.gm)) return [s.gm];
	return here;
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
			need(x.terrain || x.climate, 'bad');
			need(!x.terrain || s.lands.terrains[x.terrain], 'terrainForbidden', { terrain: x.terrain });
			return need(!x.climate || s.lands.climates[x.climate], 'climateForbidden', { climate: x.climate });
		case 'setting':
			need(!x.path.startsWith('map.w') && !x.path.startsWith('map.h'), 'bad');
			return need(cleanSetting(x.path, x.value) !== undefined, 'bad');
		case 'skip':
			return need(s.phase === 'playing' && s.stage === 'turns' && s.order[s.active] === x.seat, 'notTheirTurn');
		case 'host':
			return need(s.seats[x.seat] && !s.seats[x.seat].removed && s.host !== x.seat, 'bad');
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
		JSON.stringify([x.k, x.kind, x.id, x.seat, x.path, x.seq, x.battle, x.mod, x.text, x.target?.id]);
	return key(a) === key(b);
};

/** Opens a vote. If the proposer alone decides, it takes effect at once. */
export function openVote(tx: Tx, subject: Subject, by: SeatId | null) {
	check(tx, subject);
	const old = Object.values(tx.s.votes).find((v) => same(v.subject, subject));
	if (old) {
		// A suggestion by the app never gets in the way of an open one.
		if (!by) return;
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
		by,
		eligible: voters(tx, subject),
		ballots: {},
		unanimous: all.has(subject.k),
		round: tx.s.round
	};
	tx.set(`votes.${id}`, vote);
	if (by && vote.eligible.includes(by)) return cast(tx, id, by, true);
	tx.log('voteOpen', { subject, vote: id, quiet: setup.has(subject.k) }, { seat: by });
}

export function cast(tx: Tx, id: string, seat: SeatId, yes: boolean) {
	const v = tx.s.votes[id];
	need(v, 'missing');
	need(v.eligible.includes(seat), 'notEligible');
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
	if (result) apply(tx, v.subject);
	else if (v.subject.k === 'paletteKeep') dropEntry(tx, v.subject.id);
	else if (v.subject.k === 'bonus') bonus(tx, v.subject, !v.subject.on);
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
export function takeBack(tx: Tx, from: number, why: string, reason = '') {
	tx.set('turnAt', tx.ctx.now);
	const e = tx.log('undo', { from, why, reason });
	need(e.seq > from, 'tooOld');
}

function apply(tx: Tx, x: Subject) {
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
			if (s.order[s.active] === x.seat) endTurn(tx, 'skipped');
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
			takeBack(tx, x.seq, 'object', x.reason);
			break;
		case 'rollback':
			takeBack(tx, x.seq, 'rollback', x.reason);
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
