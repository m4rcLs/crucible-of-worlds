import * as C from './catalog.ts';
import { duration, erase, moveArtifact, nameOf, pay, perform, text } from './actions.ts';
import { changeMod, conclude, tryRoll } from './battle.ts';
import { cost, total } from './cost.ts';
import { answer } from './director.ts';
import { choosing, nextTeller, teller } from './gods.ts';
import { matches, replace } from './goals.ts';
import * as past from './legacy.ts';
import { freshPaper, openGoals, paperCommands, shared } from './paper.ts';
import { price } from './watch.ts';
import { generate } from './generator.ts';
import { activeSeat, find, members, npcs, people, players, TABLE } from './query.ts';
import { endTurn, startRound } from './rounds.ts';
import { sizeFor } from './hex.ts';
import { acting, enter, together } from './turns.ts';
import { cleanSetting, defaults, linked, isSize, readSettings } from './settings.ts';
import { need, Reject, Tx } from './tx.ts';
import type {
	Action,
	Before,
	Command,
	Context,
	Decision,
	Game,
	Lang,
	Phase,
	SeatId,
	Subject,
	WorldMap
} from './types.ts';
import { ENGINE_VERSION } from './types.ts';
import { cast, openVote, recount, takeBack } from './votes.ts';
import { finishEarly, giveOrders, vacate } from './war.ts';

export const MAX_PLAYERS = 8;
export const MAX_NPCS = 3;
const PHASES: Phase[] = ['waiting', 'palette', 'races', 'lands', 'map', 'playing'];

export function newGame(name: string, lang: Lang): Game {
	return {
		v: ENGINE_VERSION,
		name,
		lang,
		phase: 'waiting',
		host: '',
		gm: null,
		locked: false,
		settings: defaults(),
		seats: {},
		palette: { entries: [], order: [], turn: 0, last: false, done: false },
		raceList: { preset: 'classic', any: false, kinds: C.presetKinds('classic') },
		lands: {
			terrains: Object.fromEntries(C.terrains.map((t) => [t, true])) as Game['lands']['terrains'],
			climates: Object.fromEntries(C.climates.map((t) => [t, true])) as Game['lands']['climates'],
			terrain: 'grass',
			climate: 'temperate'
		},
		gen: { seed: 1, template: 'random', land: 45, rough: 50, mountains: 6, rivers: 4, mixed: 0 },
		map: null,
		imported: false,
		before: null,
		paper: null,
		age: 0,
		round: 0,
		ageRound: 0,
		year: 0,
		stage: 'turns',
		order: [],
		active: 0,
		turnAt: 0,
		rolls: {},
		ageWish: [],
		races: {},
		cities: {},
		orders: {},
		armies: {},
		avatars: {},
		artifacts: {},
		pending: {},
		battles: {},
		votes: {},
		gods: null,
		deals: 0,
		chosen: {},
		goals: null,
		acts: [],
		struck: [],
		swing: {},
		prophecies: {},
		director: null,
		epilogue: null,
		parts: {},
		used: [],
		deeds: {},
		undo: [],
		startSeq: 0,
		nextId: 1
	};
}

const isLead = (s: Game, seat: SeatId) => seat === s.host || seat === s.gm;
const inSetup = (s: Game) => s.phase !== 'playing' && s.phase !== 'finished';

function me(tx: Tx): SeatId {
	const seat = tx.ctx.seat;
	need(seat && tx.s.seats[seat] && !tx.s.seats[seat].removed, 'noSeat');
	return seat;
}
function lead(tx: Tx): SeatId {
	const seat = me(tx);
	need(isLead(tx.s, seat), 'hostOnly');
	return seat;
}

function nextPhase(tx: Tx) {
	const s = tx.s;
	const next = PHASES[PHASES.indexOf(s.phase) + 1];
	for (const p of members(s)) if (p.ready) tx.set(`seats.${p.id}.ready`, false);
	for (const v of Object.values(tx.s.votes)) tx.remove(`votes.${v.id}`);
	if (next === 'palette')
		tx.set('palette', { ...s.palette, order: people(s).map((x) => x.id), turn: 0, last: false, done: false });
	if (next === 'playing') {
		if (!s.imported) tx.set('map', generate(s, s.gen));
		if (s.settings.names.others === 'auto') tx.set('settings.names.others', s.gm ? 'off' : 'on');
		tx.set('phase', next);
		tx.set('startSeq', tx.ctx.seq + tx.events.length + 1);
		tx.log('start', { terrain: s.lands.terrain, climate: s.lands.climate }, { seat: null });
		past.begin(tx);
		startRound(tx);
		return;
	}
	tx.set('phase', next);
	tx.log('phase', { phase: next, quiet: true }, { seat: null });
}

/** Everyone still in the game is ready, and nothing in this phase is unsettled. */
function checkReady(tx: Tx) {
	const s = tx.s;
	if (s.paper || !inSetup(s) || !people(s).every((x) => x.ready)) return;
	if (s.phase === 'palette' && !s.palette.done) return;
	nextPhase(tx);
}

/** Moves to the next player in the palette. After the first pass everyone else gets one last entry. */
function paletteNext(tx: Tx, passed: boolean) {
	const p = tx.s.palette;
	const most = tx.s.settings.limits.palette ?? 0;
	const free = (x: SeatId) => !most || p.entries.filter((e) => e.by === x).length < most;
	const here = p.order.filter((x) => tx.s.seats[x] && !tx.s.seats[x].removed && free(x));
	const at = p.order[p.turn % Math.max(1, p.order.length)];
	const following = [...p.order.slice(p.order.indexOf(at) + 1), ...p.order.slice(0, p.order.indexOf(at))].filter((x) =>
		here.includes(x)
	);
	if (p.last || passed) {
		const left = p.last ? p.order.slice(p.order.indexOf(at) + 1).filter((x) => here.includes(x)) : following;
		tx.set('palette.order', left);
		tx.set('palette.turn', 0);
		tx.set('palette.last', true);
		if (!left.length) tx.set('palette.done', true);
	} else {
		const next = following[0] ?? (here.includes(at) ? at : undefined);
		if (next) tx.set('palette.turn', p.order.indexOf(next));
		else tx.set('palette.done', true);
	}
}

/** The map follows the number of players, if the group has not chosen a size. A game master needs no room. */
function fit(tx: Tx, anew = false) {
	const s = tx.s;
	const { w, h, auto } = s.settings.map;
	if (!inSetup(s) || !auto || s.imported) return;
	const size = sizeFor(members(s).filter((x) => x.id !== s.gm).length);
	if (size.w === w && size.h === h) return;
	if (s.phase === 'map' && !anew) {
		// The group is looking at this map. It grows for a newcomer, and then everyone has to agree again.
		if (size.w < w) return;
		for (const x of members(s)) if (x.ready) tx.set(`seats.${x.id}.ready`, false);
	}
	tx.set('settings.map.w', size.w);
	tx.set('settings.map.h', size.h);
}

const dice = (tx: Tx) => Math.floor(tx.random() * 4294967295);
/** Back to a map of its own. */
function ownMap(tx: Tx) {
	tx.set('before', null);
	tx.set('imported', false);
	tx.set('map', null);
	fit(tx, true);
}

function removeSeat(tx: Tx, id: SeatId, kicked: boolean) {
	const s = tx.s;
	const p = s.seats[id];
	const turn = acting(s).includes(id);
	const paletteTurn = s.phase === 'palette' && !s.palette.done && s.palette.order[s.palette.turn] === id;
	tx.set(`seats.${id}.removed`, true);
	tx.set(`seats.${id}.pledge`, null);
	if (s.gm === id) tx.set('gm', null);
	if (s.host === id) {
		// Whoever only sits at the shared screen could not lead the world.
		const next = people(tx.s).find((x) => !x.table) ?? people(tx.s)[0];
		if (next) tx.set('host', next.id);
	}
	fit(tx);
	tx.log(kicked ? 'kick' : 'leave', { name: p.name }, { keep: true });
	recount(tx, id);
	if (paletteTurn) paletteNext(tx, false);
	for (const b of Object.values(tx.s.battles)) {
		if (b.att !== id && b.def !== id) continue;
		if (b.phase === 'choice') {
			if ((b.winner === 'a' ? b.att : b.def) === id) conclude(tx, b.id, {});
		} else if (b.phase === 'orders') vacate(tx, b.id);
		else {
			if (b.att === id) tx.set(`battles.${b.id}.ok.a`, true);
			if (b.def === id) tx.set(`battles.${b.id}.ok.d`, true);
			tryRoll(tx, b.id);
		}
	}
	if (turn && people(tx.s).length) endTurn(tx, 'left', id);
	if (teller(tx.s)?.seat === id) nextTeller(tx);
	if (inSetup(tx.s) && people(tx.s).length) checkReady(tx);
}

function profile(tx: Tx, c: Command, id: SeatId) {
	const others = members(tx.s).filter((x) => x.id !== id);
	const name = nameOf(c.name).slice(0, 30);
	need(!others.some((x) => x.name.toLowerCase() === name.toLowerCase()), 'nameTaken');
	const free = C.colors.filter((x) => !others.some((o) => o.color === x));
	const color = free.includes(c.color) ? c.color : free[0];
	const symbol = C.symbols.includes(c.symbol) ? c.symbol : C.symbols[others.length % C.symbols.length];
	return { name, color, symbol };
}

const commands: Record<string, (tx: Tx, c: Command) => void> = {
	join(tx, c) {
		const s = tx.s;
		const id = tx.ctx.seat;
		need(id && !s.seats[id], 'already');
		need(!s.locked, 'locked');
		need(s.phase !== 'finished', 'finished');
		need(s.phase !== 'playing' || s.settings.turns.late, 'locked');
		need(members(s).length < MAX_PLAYERS, 'lobbyFull');
		const p = profile(tx, c, id);
		tx.set(`seats.${id}`, {
			id,
			...p,
			ready: false,
			removed: false,
			muted: false,
			inGame: false,
			power: 0,
			low: 0,
			pledge: null,
			spent: {}
		});
		if (!s.host) {
			tx.set('host', id);
			tx.set('settings.map.auto', true);
		}
		fit(tx);
		if (s.phase === 'palette' && !s.palette.done && !s.palette.last) tx.set('palette.order', [...s.palette.order, id]);
		tx.log('join', { name: p.name, late: s.phase === 'playing' }, { keep: true });
	},
	profile(tx, c) {
		const id = me(tx);
		const p = profile(tx, c, id);
		for (const [k, v] of Object.entries(p)) tx.set(`seats.${id}.${k}`, v);
		tx.log('profile', { quiet: true }, { keep: true });
	},
	leave(tx) {
		removeSeat(tx, me(tx), false);
	},
	kick(tx, c) {
		const by = me(tx);
		need(by === tx.s.host, 'hostOnly');
		need(tx.s.seats[c.seat] && !tx.s.seats[c.seat].removed && c.seat !== by, 'missing');
		removeSeat(tx, c.seat, true);
	},
	/** A god without a person: in a place of its own, or in one that its player has left. */
	npc(tx, c) {
		lead(tx);
		const s = tx.s;
		need(s.phase !== 'finished', 'finished');
		need(npcs(s).length < MAX_NPCS, 'npcMany', { max: MAX_NPCS });
		need(members(s).length < MAX_PLAYERS, 'lobbyFull');
		const old = c.seat === undefined ? undefined : s.seats[c.seat];
		need(old?.removed || c.seat === undefined, 'missing');
		const temper = C.tempers.includes(c.temper) ? c.temper : C.tempers[Math.floor(tx.random() * C.tempers.length)];
		const id = old?.id ?? tx.id('n');
		const p = profile(tx, c, id);
		const fresh = { inGame: false, power: 0, low: 0, spent: {} };
		tx.set(`seats.${id}`, {
			...(old ?? fresh),
			id,
			...p,
			ready: false,
			removed: false,
			muted: false,
			pledge: null,
			npc: { temper }
		});
		fit(tx);
		tx.log('npc', { name: p.name, temper, ...(old ? { before: old.name } : {}) }, { keep: true, seat: null });
	},
	/** An empty seat continues under a new player, who keeps power and creations. */
	takeOver(tx, c) {
		const s = tx.s;
		const old = s.seats[c.seat];
		// Whoever comes back also gets their place back from an NPC god.
		need(old?.removed || old?.npc || old?.table, 'missing');
		need(!old.removed || members(s).length < MAX_PLAYERS, 'lobbyFull');
		const p = profile(tx, c, c.seat);
		for (const [k, v] of Object.entries(p)) tx.set(`seats.${c.seat}.${k}`, v);
		tx.set(`seats.${c.seat}.removed`, false);
		tx.set(`seats.${c.seat}.muted`, false);
		if (old.npc) tx.remove(`seats.${c.seat}.npc`);
		if (old.table) tx.remove(`seats.${c.seat}.table`);
		if (s.paper && (s.seats[s.host]?.removed || s.seats[s.host]?.table)) tx.set('host', c.seat);
		fit(tx);
		if (old.table && old.name === p.name) tx.log('device', { name: p.name }, { keep: true, seat: c.seat });
		else tx.log('takeOver', { name: p.name, before: old.name }, { keep: true, seat: c.seat });
	},
	forget(tx, c) {
		const id = c.seat ?? me(tx);
		need(id === tx.ctx.seat || tx.ctx.seat === tx.s.host, 'hostOnly');
		need(tx.s.seats[id], 'missing');
		const n = Object.keys(tx.s.seats).indexOf(id) + 1;
		tx.set(`seats.${id}.name`, tx.s.lang === 'de' ? `Unbekannte Gottheit ${n}` : `Unknown god ${n}`);
		tx.log('forget', { quiet: true }, { keep: true, seat: null });
	},
	mute(tx, c) {
		need(me(tx) === tx.s.host && tx.s.seats[c.seat], 'hostOnly');
		tx.set(`seats.${c.seat}.muted`, c.on === true);
		tx.log('mute', { quiet: true }, { keep: true });
	},
	lock(tx, c) {
		lead(tx);
		tx.set('locked', c.on === true);
		tx.log('lock', { on: c.on === true, quiet: true }, { keep: true });
	},
	host(tx, c) {
		need(me(tx) === tx.s.host, 'hostOnly');
		need(
			people(tx.s).some((x) => x.id === c.seat && !x.table),
			'missing'
		);
		tx.set('host', c.seat);
		tx.log('host', { name: tx.s.seats[c.seat].name }, { keep: true });
	},
	gm(tx, c) {
		need(me(tx) === tx.s.host, 'hostOnly');
		need(inSetup(tx.s), 'started');
		need(c.seat === null || people(tx.s).some((x) => x.id === c.seat), 'missing');
		tx.set('gm', c.seat);
		for (const v of Object.values(tx.s.votes)) tx.remove(`votes.${v.id}`);
		fit(tx);
		tx.log('gm', { name: c.seat ? tx.s.seats[c.seat].name : '' });
	},
	rename(tx, c) {
		lead(tx);
		tx.set('name', nameOf(c.name));
		tx.log('worldName', { name: tx.s.name });
	},
	setting(tx, c) {
		lead(tx);
		// At a table with paper the group agrees by talking, also later on.
		need(inSetup(tx.s) || tx.s.paper, 'started');
		const list = Array.isArray(c.values) ? c.values.slice(0, 300) : [[c.path, c.value]];
		for (const [path, value] of list) {
			const v = cleanSetting(String(path), value);
			need(v !== undefined, 'bad');
			tx.set(`settings.${path}`, v);
		}
		tx.set('settings', linked(tx.s.settings));
		// A width or height of their own takes the place of the automatic one.
		const paths = list.map(([path]: unknown[]) => String(path));
		if (!paths.includes('map.auto') && paths.some(isSize)) tx.set('settings.map.auto', false);
		fit(tx);
		if (tx.s.paper) openGoals(tx);
		tx.log('setup', { quiet: true });
	},
	/** The group plays on paper: no map, and the app only keeps the books. */
	paper(tx, c) {
		lead(tx);
		need(tx.s.phase === 'waiting', 'started');
		tx.set('paper', c.on === false ? null : freshPaper());
		tx.log('setup', { quiet: true });
	},
	/** Somebody at the shared screen, without a device. The server gives the number of the seat. */
	player(tx, c) {
		lead(tx);
		const s = tx.s;
		need(s.paper, 'notNow');
		need(typeof c.id === 'string' && /^s\w{4,40}$/.test(c.id) && !s.seats[c.id], 'bad');
		need(s.phase !== 'finished', 'finished');
		need(members(s).length < MAX_PLAYERS, 'lobbyFull');
		const p = profile(tx, c, c.id);
		tx.set(`seats.${c.id}`, {
			id: c.id,
			...p,
			ready: false,
			removed: false,
			muted: false,
			inGame: false,
			power: 0,
			low: 0,
			pledge: null,
			spent: {},
			table: true
		});
		tx.log('join', { name: p.name, late: s.phase === 'playing' }, { keep: true, seat: c.id });
	},
	settings(tx, c) {
		lead(tx);
		need(inSetup(tx.s), 'started');
		tx.set('settings', readSettings(c.settings));
		fit(tx);
		tx.log('setup', { quiet: true });
	},
	gen(tx, c) {
		lead(tx);
		need(inSetup(tx.s), 'started');
		const n = (v: unknown, min: number, max: number, old: number) =>
			typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : old;
		const g = tx.s.gen;
		tx.set('gen', {
			seed: n(c.seed, 0, 4294967295, g.seed),
			template: ['random', 'one', 'two', 'islands', 'inland', 'blank'].includes(c.template) ? c.template : g.template,
			land: n(c.land, 5, 95, g.land),
			rough: n(c.rough, 0, 100, g.rough),
			mountains: n(c.mountains, 0, 40, g.mountains),
			rivers: n(c.rivers, 0, 20, g.rivers),
			mixed: n(c.mixed, 0, 100, g.mixed ?? 0)
		});
		if (tx.s.imported) ownMap(tx);
		tx.log('setup', { quiet: true });
	},
	/** A thousand years later: the new world stands on the map of an old one. */
	before(tx, c) {
		lead(tx);
		need(inSetup(tx.s), 'started');
		if (c.off === true) {
			if (tx.s.before) ownMap(tx);
			return void tx.log('setup', { quiet: true });
		}
		const land = readMap(c.map);
		const things = past.readThings(c.things, land.w * land.h, text);
		const plain: Before = { name: nameOf(c.name), seed: dice(tx), wear: 'little', land, things };
		const old = past.reroll(plain, tx.s.lang, () => tx.random());
		tx.set('before', old);
		tx.set('map', past.later(old));
		tx.set('imported', true);
		tx.set('settings.map.w', land.w);
		tx.set('settings.map.h', land.h);
		tx.log('setup', { quiet: true });
	},
	/** What has become of one thing, or everything rolled again. */
	relic(tx, c) {
		lead(tx);
		need(inSetup(tx.s), 'started');
		const b = tx.s.before;
		need(b?.land, 'notNow');
		const x = typeof c.id === 'string' && Object.hasOwn(b.things, c.id) ? b.things[c.id] : undefined;
		need(x || c.id === undefined, 'missing');
		let next: Before;
		if (!x || c.roll === true) next = past.reroll(b, tx.s.lang, () => tx.random(), x?.id);
		else {
			const fates: readonly string[] = past.BECAME[x.t];
			need(c.fate === undefined || fates.includes(c.fate), 'bad');
			const now = c.now === undefined ? x.now : nameOf(c.now);
			next = { ...b, things: { ...b.things, [x.id]: { ...x, now, fate: c.fate ?? x.fate } } };
		}
		tx.set('before.things', next.things);
		tx.set('map.places', past.signs(tx.s.map!, next));
		tx.log('setup', { quiet: true });
	},
	/** How far coasts, forests and rivers have moved. */
	weather(tx, c) {
		lead(tx);
		need(inSetup(tx.s), 'started');
		const b = tx.s.before;
		need(b?.land, 'notNow');
		const wear = past.weathers.includes(c.wear) ? c.wear : b.wear;
		const next = { ...b, wear, seed: c.roll === true ? dice(tx) : b.seed };
		tx.set('before.wear', next.wear);
		tx.set('before.seed', next.seed);
		tx.set('map', past.later(next));
		tx.log('setup', { quiet: true });
	},
	importMap(tx, c) {
		lead(tx);
		need(inSetup(tx.s), 'started');
		const map = readMap(c.map);
		tx.set('before', null);
		tx.set('map', map);
		tx.set('imported', true);
		tx.set('settings.map.w', map.w);
		tx.set('settings.map.h', map.h);
		tx.log('setup', { quiet: true });
	},
	ready(tx, c) {
		const id = me(tx);
		need(inSetup(tx.s), 'started');
		tx.set(`seats.${id}.ready`, c.on !== false);
		tx.log('ready', { quiet: true });
		checkReady(tx);
	},
	advance(tx) {
		lead(tx);
		need(inSetup(tx.s), 'started');
		nextPhase(tx);
	},
	palette(tx, c) {
		const id = me(tx);
		const p = tx.s.palette;
		need(tx.s.phase === 'palette' && !p.done, 'notNow');
		const turn = p.order[p.turn];
		need(turn === id || (c.skip && isLead(tx.s, id)), 'notYourTurn');
		if (c.pass || c.skip) {
			tx.log('palettePass', { quiet: true }, { seat: turn });
			// Skipping an absent player is not a pass and does not end the phase.
			paletteNext(tx, !c.skip);
			return;
		}
		const entry = text(c.text, 200);
		need(entry && (c.list === 'yes' || c.list === 'no'), 'text');
		const eid = tx.id('e');
		tx.set('palette.entries', [...p.entries, { id: eid, list: c.list, text: entry, by: id }]);
		tx.log('paletteAdd', { text: entry, list: c.list });
		paletteNext(tx, false);
	},
	propose(tx, c) {
		const id = me(tx);
		const x = { ...(c.subject ?? {}) } as Subject;
		const allowed: Record<string, boolean> = {
			preset: inSetup(tx.s),
			kind: inSetup(tx.s),
			terrain: inSetup(tx.s),
			climate: inSetup(tx.s),
			landPreset: inSetup(tx.s),
			default: inSetup(tx.s),
			setting: !inSetup(tx.s),
			paletteAdd: tx.s.phase !== 'waiting' && (tx.s.phase !== 'palette' || tx.s.palette.done),
			paletteRemove: tx.s.phase !== 'waiting',
			paletteKeep: tx.s.phase !== 'waiting',
			object: tx.s.phase === 'playing',
			rollback: tx.s.phase === 'playing' || tx.s.phase === 'finished',
			skip: tx.s.phase === 'playing',
			host: true,
			reopen: tx.s.phase === 'finished',
			bonus: tx.s.phase === 'playing'
		};
		need(allowed[x.k], 'notNow');
		if (x.k === 'paletteAdd') x.text = text(x.text, 200);
		if (x.k === 'paletteRemove' || x.k === 'paletteKeep')
			x.text = tx.s.palette.entries.find((e) => e.id === x.id)?.text ?? '';
		if (x.k === 'object' || x.k === 'rollback') x.reason = text(x.reason, 300);
		openVote(tx, x, id);
	},
	vote(tx, c) {
		cast(tx, String(c.vote), me(tx), typeof c.option === 'number' ? c.option : c.yes === true);
	},
	/** Host and GM can skip an absent player directly. */
	skip(tx, c) {
		lead(tx);
		const seat = together(tx.s) ? c.seat : activeSeat(tx.s);
		need(acting(tx.s).includes(seat), 'notNow');
		endTurn(tx, 'skipped', seat);
	},
	timeout(tx) {
		need(tx.ctx.seat === null, 'bad');
		const hours = tx.s.settings.turns.timer;
		const late = acting(tx.s);
		need(hours && late.length && tx.ctx.now - tx.s.turnAt >= hours * 3_600_000, 'notNow');
		for (const id of late) endTurn(tx, 'skipped', id);
	},
	act(tx, c) {
		const id = me(tx);
		need(activeSeat(tx.s) === id, 'notYourTurn');
		need(c.action && typeof c.action.do === 'string', 'bad');
		const { givers: _givers, ...a } = c.action as Action;
		if (!tx.s.seats[id].npc) delete a.say;
		const undo = tx.s.undo;
		const rounds = duration(tx.s, a);
		if (rounds > 0) {
			// Declared now, takes effect later: the rules are checked both times.
			perform(new Tx(tx.s, { ...tx.ctx }), id, a);
			const { price: paid, givers } = pay(tx, id, a);
			if (givers.length) a.givers = givers;
			if (a.via) {
				tx.set(`deeds.${a.via}`, 'immortal');
				tx.set('used', [...tx.s.used, `deed:${a.via}`]);
			}
			if (a.do === 'commandAvatar') tx.set(`deeds.${a.avatar}`, 'mortal');
			if (a.task === 'march')
				need(
					!Object.values(tx.s.pending).some((p) => p.action.task === 'march' && p.action.army === a.army),
					'marching'
				);
			const pid = tx.id('q');
			const due = tx.s.round + rounds;
			tx.set(`pending.${pid}`, {
				id: pid,
				seat: id,
				action: a,
				declared: tx.s.round,
				due,
				attack: !!a.attack,
				hurried: 0,
				paid
			});
			const army = a.army ? tx.s.armies[a.army] : undefined;
			const from = tx.s.acts.length;
			if (a.attack) tx.action = { seat: id, a };
			tx.log('declare', {
				what: a.do,
				task: a.task,
				attack: !!a.attack,
				name: army?.name ?? a.name,
				due,
				paid,
				hex: a.to ?? a.hexes?.[0] ?? a.hex,
				...(a.say ? { say: a.say } : {})
			});
			tx.action = null;
			price(tx, from, paid);
		} else {
			const { price: paid, givers } = pay(tx, id, a);
			if (givers.length) a.givers = givers;
			const n = tx.events.length;
			const from = tx.s.acts.length;
			perform(tx, id, a);
			price(tx, from, paid);
			const first = tx.events[n];
			if (first) first.data.paid = paid;
		}
		tx.set('undo', tx.hasDice ? [] : [...undo, tx.ctx.seq]);
	},
	/** An answer to the event the Director has announced: prevent it, send it elsewhere, or make use of it. */
	omen(tx, c) {
		const id = me(tx);
		// On its own turn a god can take the answer back. Otherwise nobody undoes what others have seen.
		const own = activeSeat(tx.s) === id;
		answer(tx, id, c);
		tx.set('undo', own ? [...tx.s.undo, tx.ctx.seq] : []);
	},
	hurry(tx, c) {
		const id = me(tx);
		need(activeSeat(tx.s) === id, 'notYourTurn');
		const p = tx.s.pending[c.pending];
		need(p, 'missing');
		const least = p.declared + (p.attack ? tx.s.settings.limits.attackMin : 0);
		need(p.due - 1 >= Math.max(least, tx.s.round), 'soonEnough');
		const price = tx.s.settings.extra.hurry;
		const own = tx.s.seats[id].power;
		need(own >= price, 'power', { need: price, have: own });
		tx.set(`seats.${id}.power`, own - price);
		tx.set(`pending.${p.id}.due`, p.due - 1);
		tx.set(`pending.${p.id}.hurried`, p.hurried + 1);
		tx.set('undo', [...tx.s.undo, tx.ctx.seq]);
		tx.log('hurry', { due: p.due - 1, paid: price });
	},
	pledge(tx, c) {
		const id = me(tx);
		need(tx.s.phase === 'playing', 'notNow');
		const amount = Math.round(Number(c.amount) || 0);
		if (amount <= 0) tx.set(`seats.${id}.pledge`, null);
		else {
			const to = tx.s.seats[c.to];
			need(to && to.id !== id && to.inGame && !to.removed && !to.npc, 'missing');
			const have = tx.s.seats[id].power;
			need(have >= amount, 'power', { need: amount, have });
			tx.set(`seats.${id}.pledge`, { to: c.to, amount });
		}
		tx.log('pledge', { amount: Math.max(0, amount), to: tx.s.seats[c.to]?.name });
	},
	endTurn(tx, c) {
		const id = tx.s.paper ? (lead(tx), activeSeat(tx.s)) : me(tx);
		need(id && activeSeat(tx.s) === id, 'notYourTurn');
		endTurn(tx, 'done', id, tx.s.seats[id].npc && typeof c.say === 'string' ? { say: c.say } : undefined);
	},
	/** Whoever has finished can go on, as long as the others still play. */
	resume(tx) {
		const id = me(tx);
		need(together(tx.s) && acting(tx.s).length, 'notNow');
		const p = tx.s.parts[id];
		need(p?.done, 'notNow');
		tx.set(`seats.${id}.low`, p.low ?? 0);
		tx.set(`parts.${id}.done`, false);
		tx.log('resume', { quiet: true });
	},
	undo(tx) {
		const id = tx.s.paper ? lead(tx) : me(tx);
		need(tx.s.paper || activeSeat(tx.s) === id, 'notYourTurn');
		const from = tx.s.undo.at(-1);
		need(from !== undefined, 'nothingUndo');
		takeBack(tx, from, 'self');
	},
	ageWish(tx, c) {
		const id = me(tx);
		need(tx.s.phase === 'playing', 'notNow');
		const rest = tx.s.ageWish.filter((x) => x !== id);
		tx.set('ageWish', c.on ? [...rest, id] : rest);
		tx.log('ageWish', { on: !!c.on, age: tx.s.age });
	},
	bonus(tx, c) {
		changeMod(tx, me(tx), c);
	},
	agree(tx, c) {
		const id = me(tx);
		const b = tx.s.battles[c.battle];
		need(b?.phase === 'bonuses', 'missing');
		// Host and GM can go on for someone who is absent.
		const force = c.force === true && isLead(tx.s, id);
		need(force || id === b.att || id === b.def, 'notYours');
		if (force || id === b.att) tx.set(`battles.${b.id}.ok.a`, true);
		if (force || id === b.def) tx.set(`battles.${b.id}.ok.d`, true);
		tx.log('agree', { quiet: true });
		tryRoll(tx, b.id);
	},
	/** Orders for the own side. The server keeps them until both sides have given theirs. */
	orders(tx, c) {
		const id = me(tx);
		giveOrders(tx, id, c, c.force === true && isLead(tx.s, id));
	},
	finish(tx, c) {
		const id = me(tx);
		finishEarly(tx, id, c, c.force === true && isLead(tx.s, id));
	},
	decide(tx, c) {
		const id = me(tx);
		const b = tx.s.battles[c.battle];
		need(b?.phase === 'choice', 'missing');
		const winner = b.winner === 'a' ? b.att : b.def;
		const force = c.force === true && isLead(tx.s, id);
		need(winner === id || force, 'notYours');
		conclude(tx, b.id, winner === id ? c : {});
		tx.set('undo', []);
	},
	/** Moving equipment between hands costs nothing. */
	equip(tx, c) {
		const id = me(tx);
		const x = tx.s.artifacts[c.artifact];
		need(x && !x.gone && x.place.t === 'avatar', 'missing');
		const v = tx.s.avatars[x.place.id];
		need(v.by === id && v.alive, 'notYours');
		if (c.on) {
			const worn = Object.values(tx.s.artifacts).filter(
				(y) => !y.gone && y.equipped && y.place.t === 'avatar' && y.place.id === v.id
			);
			need(worn.length < 3, 'equipFull');
		}
		tx.set(`artifacts.${x.id}.equipped`, c.on === true);
		tx.log('equip', { name: v.name, artifact: x.name, quiet: true });
	},
	/** Names, descriptions and stories are free, because they only add to the lore. */
	describe(tx, c) {
		const id = me(tx);
		const x = find(tx.s, c.ref);
		need(x, 'missing');
		const owner = c.ref.t === 'race' ? x.creators.includes(id) : x.by === id;
		need(owner || isLead(tx.s, id), 'notYours');
		const base = `${TABLE[c.ref.t as 'race']}.${x.id}`;
		if (c.name !== undefined && c.name !== x.name) {
			tx.set(`${base}.name`, nameOf(c.name));
			tx.log('renamed', { before: x.name, name: text(c.name, 60), ref: c.ref });
		}
		if (c.epithet !== undefined && c.ref.t === 'avatar') tx.set(`${base}.epithet`, text(c.epithet, 80));
		if (c.desc !== undefined) tx.set(`${base}.desc`, text(c.desc, 4000));
		if (!tx.events.length) tx.log('described', { name: x.name, ref: c.ref, quiet: true });
	},
	story(tx, c) {
		me(tx);
		need(Number.isInteger(c.seq) && c.seq >= tx.s.startSeq && c.seq < tx.ctx.seq, 'missing');
		// The question it answers belongs to the story, otherwise nobody understands it later.
		const ask = /^ask_[a-z]+_\d+$/.test(c.ask) ? { ask: c.ask } : {};
		// Stories come from other devices, so undoing something at the shared screen leaves them alone.
		const keep = !!tx.s.paper;
		tx.log('story', { of: c.seq, text: text(c.text, 4000), ...ask, quiet: true }, { keep });
	},
	place(tx, c) {
		const id = me(tx);
		need(tx.s.phase === 'playing' && tx.s.map, 'notNow');
		const m = tx.s.map;
		if (c.river) {
			const r = m.rivers[c.river];
			need(r, 'missing');
			tx.set(`map.rivers.${r.id}.name`, nameOf(c.name));
			tx.log('named', { name: text(c.name, 60), kind: 'river', hex: r.hexes[0], first: !r.name });
			return;
		}
		if (c.id) {
			const p = m.places[c.id];
			need(p, 'missing');
			need(p.by === id || isLead(tx.s, id), 'notYours');
			if (c.remove) {
				need(p.region, 'bad');
				tx.remove(`map.places.${p.id}`);
			} else tx.set(`map.places.${p.id}.name`, nameOf(c.name));
			tx.log('named', {
				name: c.remove ? p.name : text(c.name, 60),
				kind: 'region',
				removed: !!c.remove,
				hex: p.hexes[0]
			});
			return;
		}
		// A hex has one region only. Land that already has a name keeps it.
		const named = new Set(Object.values(m.places).flatMap((p) => (p.region ? p.hexes : [])));
		const hexes = (Array.isArray(c.hexes) ? c.hexes : []).filter(
			(h: unknown) =>
				Number.isInteger(h) && (h as number) >= 0 && (h as number) < m.terrain.length && !named.has(h as number)
		);
		need(hexes.length && hexes.length <= 2400 && Object.keys(m.places).length < 300, 'hexes');
		const pid = tx.id('p');
		tx.set(`map.places.${pid}`, {
			id: pid,
			name: nameOf(c.name),
			kind: 'region',
			hexes: [...new Set(hexes)],
			by: id,
			region: true
		});
		tx.log('named', { name: text(c.name, 60), kind: 'region', hex: hexes[0], hexes, first: true });
	},
	/** Which of the two drawn gods it is stays with the server; the world only learns that the choice is made. */
	keepGod(tx, c) {
		const id = me(tx);
		need(choosing(tx.s, id), 'godKept');
		need(c.n === 0 || c.n === 1, 'bad');
		tx.set(`chosen.${tx.s.gods!.deal}:${id}`, true);
		tx.log('godKept', { quiet: true }, { keep: true });
	},
	/** Takes an open objective for something done in this turn. */
	fulfil(tx, c) {
		const id = me(tx);
		need(activeSeat(tx.s) === id, 'notYourTurn');
		const g = tx.s.goals;
		need(g && g.row.includes(c.card), 'missing');
		need(!g.done, 'goalOnce');
		const m = matches(tx.s, id).find((x) => x.card === c.card);
		need(m, 'goalNot');
		const how = text(c.how, 500);
		need(how || !m.word, 'goalHow');
		tx.set('goals.done', true);
		tx.set('goals.any', true);
		tx.set(`goals.due.${id}`, (g.due[id] ?? 0) + m.power);
		tx.log('goal', { card: m.card, age: g.age, power: m.power, of: m.acts, ...(how ? { story: how } : {}) });
		tx.log('goalNew', { card: replace(tx, m.card), age: g.age }, { seat: null });
		// The new card is known now, so this cannot be taken back without the others.
		tx.set('undo', []);
	},
	/** One open prophecy per player in the last age, if the gods are in play. */
	prophecy(tx, c) {
		const id = me(tx);
		need(tx.s.gods && tx.s.age === 2, 'notNow');
		need(activeSeat(tx.s) === id, 'notYourTurn');
		need(!Object.values(tx.s.prophecies).some((p) => p.by === id && !p.done), 'prophecyOpen');
		const said = text(c.text, 300);
		need(said, 'text');
		const pid = tx.id('y');
		tx.set(`prophecies.${pid}`, {
			id: pid,
			by: id,
			text: said,
			round: tx.s.round,
			turn: turnNumber(tx.s),
			done: false
		});
		tx.log('prophecy', { text: said });
	},
	prophecyTrue(tx, c) {
		me(tx);
		need(tx.s.phase === 'playing', 'notNow');
		const p = Object.hasOwn(tx.s.prophecies, c.id) ? tx.s.prophecies[c.id] : undefined;
		need(p && !p.done, 'missing');
		need(p.turn !== turnNumber(tx.s), 'prophecySoon');
		tx.set(`prophecies.${p.id}.done`, true);
		tx.log('prophecyTrue', { text: p.text, name: tx.s.seats[p.by]?.name });
	},
	/** The gods tell how the world goes on: one to three sentences each. */
	epilogue(tx, c) {
		const id = me(tx);
		const now = teller(tx.s);
		need(now, 'notNow');
		const skip = c.skip === true && (id === now.seat || isLead(tx.s, id));
		const scribe = !!tx.s.paper && isLead(tx.s, id);
		need(id === now.seat || skip || scribe, 'notYourTurn');
		if (!skip) {
			const lines = (Array.isArray(c.lines) ? c.lines : []).map((x: unknown) => text(x, 400)).filter(Boolean);
			need(lines.length > 0, 'text');
			need(lines.length <= now.say, 'epilogueLong', { max: now.say });
			tx.log('epilogue', { god: now.god, story: lines.join(' ') }, { seat: now.seat });
		}
		nextTeller(tx);
		if (skip) tx.log('epilogueSkip', { quiet: true }, { seat: now.seat });
	}
};
const turnNumber = (s: Game) => s.round * 100 + (s.stage !== 'turns' ? 99 : together(s) ? 0 : s.active);
/** Commands that belong to the own turn. */
const OWN_TURN = new Set(['act', 'hurry', 'endTurn', 'undo', 'fulfil', 'prophecy']);
export const commandKeys = [...Object.keys(commands), ...Object.keys(paperCommands)];

/** Checks a map from a world file completely before it is used. */
export function readMap(x: any): WorldMap {
	const n = x?.w * x?.h;
	need(
		Number.isInteger(x?.w) && Number.isInteger(x?.h) && x.w >= 5 && x.h >= 5 && x.w <= 60 && x.h <= 60 && n <= 2500,
		'file'
	);
	const list = (v: unknown, ok: (y: any) => boolean) => {
		need(Array.isArray(v) && v.length === n && v.every(ok), 'file');
		return v as any[];
	};
	const hexes = (v: unknown) =>
		(Array.isArray(v) ? v : []).filter((h) => Number.isInteger(h) && h >= 0 && h < n).slice(0, 2500) as number[];
	const items = (v: unknown) => (v && typeof v === 'object' ? Object.values(v) : []).slice(0, 300) as any[];
	const rivers: WorldMap['rivers'] = {};
	items(x.rivers).forEach((r, i) => {
		const path = hexes(r?.hexes);
		if (path.length > 1) rivers[`i${i}`] = { id: `i${i}`, name: text(r.name, 60), hexes: path };
	});
	const places: WorldMap['places'] = {};
	items(x.places).forEach((p, i) => {
		const at = hexes(p?.hexes);
		const name = text(p?.name, 60);
		// A rumour without the thing it tells of would only mislead.
		if (at.length && name && p.kind !== 'rumour')
			places[`j${i}`] = {
				id: `j${i}`,
				name,
				kind: ([...C.landmarks, ...C.remains] as string[]).includes(p.kind) ? p.kind : p.region ? 'region' : 'other',
				hexes: p.region ? at : at.slice(0, 1),
				by: null,
				region: !!p.region
			};
	});
	return {
		w: x.w,
		h: x.h,
		seed: Number.isInteger(x.seed) ? x.seed : 1,
		terrain: list(x.terrain, (t) => C.terrains.includes(t)),
		climate: list(x.climate, (t) => C.climates.includes(t)),
		align: list(x.align, (v) => Number.isInteger(v) && Math.abs(v) <= 99),
		owner: Array(n).fill(null),
		shaped: Array(n).fill(null),
		rivers,
		places
	};
}

/** Steps that can be taken back at the shared screen. */
const STEPS = 50;
/** A command in a companion world. Everything that is not a matter of the seats can be undone freely, dice too. */
function record(tx: Tx, c: Command, book: boolean) {
	need(book || shared.has(c.do), 'notNow');
	if (book) {
		lead(tx);
		paperCommands[c.do](tx, c);
	} else commands[c.do](tx, c);
	if (c.do === 'leave' || c.do === 'kick') {
		// Otherwise an undo could give the turn back to somebody who is gone.
		if (tx.s.undo.length) tx.set('undo', []);
	} else if (!['undo', 'begin'].includes(c.do) && tx.s.phase !== 'waiting' && tx.events.some((e) => !e.keep))
		tx.set('undo', [...tx.s.undo.slice(1 - STEPS), tx.ctx.seq]);
	return tx.finish();
}

/** Decides on a command. The given state is never changed. */
export function decide(state: Game, command: Command, ctx: Context): Decision {
	try {
		const book = !!command && Object.hasOwn(paperCommands, command.do ?? '');
		need(book || (command && Object.hasOwn(commands, command.do ?? '')), 'bad');
		const tx = new Tx(state, { ...ctx });
		if (state.paper) return { ok: true, events: record(tx, command, book), state: tx.s };
		need(!book, 'notNow');
		if (OWN_TURN.has(command.do)) enter(tx, ctx.seat);
		commands[command.do](tx, command);
		// Undoing would take back what someone else has done since, so it ends here.
		if (together(tx.s) && tx.s.undo.length && ctx.seat !== activeSeat(tx.s) && tx.events.some((e) => !e.keep))
			tx.set('undo', []);
		return { ok: true, events: tx.finish(), state: tx.s };
	} catch (e) {
		if (e instanceof Reject) return { ok: false, code: e.code, params: e.params };
		throw e;
	}
}

/** Tries an action without consequences, for previews in the browser. */
export function tryAction(state: Game, seat: SeatId, action: Action): Decision {
	return decide(state, { do: 'act', action }, { seat, now: 0, seq: 1e9, d6: () => 3, random: () => 0.5 });
}

export * from './types.ts';
export * from './cost.ts';
export * from './query.ts';
export { acting, together, turnOf } from './turns.ts';
export * from './explain.ts';
export { chosen, options } from './votes.ts';
export { choosing, drawn, godOf, GODS, reward, share, teller } from './gods.ts';
export { elsewhere, GIFT, PREVENT, given, storyteller, struck, tension, told, whereabouts } from './director.ts';
export { mend, mended } from './mend.ts';
export { fateKeys, FATES } from './fates.ts';
export { FIGHTERS, fixable, LOOSE, makes, named, priceOf, renames, resting, TARGETS, TASKS } from './paper.ts';
export { BECAME, heir, heirs, MAX_RELICS, relicAt, relicKinds, wear, weather, weathers } from './legacy.ts';
export { goalCards, matches, needsWord, VALUE, type Match } from './goals.ts';
export { evolve, gist, replay, voided, patch, Reject } from './tx.ts';
export { generate, seeded } from './generator.ts';
export { duration, marchInfo, enemiesAt, carried, text } from './actions.ts';
export { sum } from './battle.ts';
export { nameless } from './regions.ts';
export { armySize, ground, raise, readOrders, refill, troopsKnown, troopsOf } from './war.ts';
export { cost, total, generate as generateMap, moveArtifact as _moveArtifact, erase as _erase, players };
