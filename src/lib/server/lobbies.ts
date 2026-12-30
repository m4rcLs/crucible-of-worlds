import { and, asc, desc, eq, gt, gte, inArray, lt } from 'drizzle-orm';
import {
	choosing,
	decide,
	drawn,
	ENGINE_VERSION,
	gist,
	godOf,
	mend,
	newGame,
	readOrders,
	replay,
	voided
} from '#lib/engine/index.ts';
import type { Command, Game, GameEvent, Hidden, Lang, SeatId } from '#lib/engine/index.ts';
import type { Orders } from '#lib/engine/field.ts';
import { tally, type Sums, type Tally } from '#lib/engine/tally.ts';
import { known, type ChatLine, type LogEntry, type Own, type StreamMessage } from '#lib/shared.ts';
import { invent } from '#lib/names/index.ts';
import { d6, hash, newCode, newId, newToken, random, shuffled } from './crypto.ts';
import { db } from './db.ts';
import { announce } from './notify.ts';
import { due, REST, rest, wake } from './npc.ts';
import { bury } from './numbers.ts';
import * as past from './past.ts';
import * as pictures from './pictures.ts';
import * as t from './schema.ts';

type Listener = (m: StreamMessage) => void;

interface Lobby {
	id: string;
	state: Game;
	seq: number;
	/** History without the changes themselves; those stay in the database. */
	log: LogEntry[];
	gone: Set<number>;
	listeners: Map<Listener, SeatId | null>;
	used: number;
}

const open = new Map<string, Lobby>();
const MAX_EVENTS = 40_000;

const slim = (e: GameEvent): LogEntry => {
	const { p: _p, ...rest } = e;
	return rest;
};
const unpack = (r: { body: string }): GameEvent => JSON.parse(r.body);

function readEvents(id: string, after = 0): GameEvent[] {
	return db
		.select({ body: t.event.body })
		.from(t.event)
		.where(and(eq(t.event.lobby, id), gt(t.event.seq, after)))
		.orderBy(asc(t.event.seq))
		.all()
		.map(unpack);
}

/** Newest saved state before a given event, or the empty start. */
function base(id: string, before = Infinity): { state: Game; seq: number } {
	const row = db
		.select()
		.from(t.snapshot)
		.where(and(eq(t.snapshot.lobby, id), before === Infinity ? undefined : lt(t.snapshot.seq, before)))
		.orderBy(desc(t.snapshot.seq))
		.limit(1)
		.get();
	const l = db.select().from(t.lobby).where(eq(t.lobby.id, id)).get()!;
	const start = newGame(l.name, l.language as Lang);
	// Worlds saved by an older version lack what has been added since.
	if (row) return { state: { ...start, ...JSON.parse(row.state) }, seq: row.seq };
	return { state: start, seq: 0 };
}

export function get(id: string): Lobby | null {
	const known = open.get(id);
	if (known) {
		known.used = Date.now();
		return known;
	}
	const row = db.select().from(t.lobby).where(eq(t.lobby.id, id)).get();
	if (!row) return null;
	const from = base(id);
	const events = readEvents(id);
	const state = replay(
		from.state,
		events.filter((e) => e.seq > from.seq)
	);
	const lobby: Lobby = {
		id,
		state,
		seq: events.at(-1)?.seq ?? 0,
		log: events.map(slim),
		gone: voided(events),
		listeners: new Map(),
		used: Date.now()
	};
	open.set(id, lobby);
	return lobby;
}

export function create(name: string, language: Lang, practice = false): string {
	const id = newId();
	const now = Date.now();
	for (let i = 0; ; i++) {
		try {
			db.insert(t.lobby)
				.values({
					id,
					code: newCode(),
					name,
					language,
					practice,
					engineVersion: ENGINE_VERSION,
					createdAt: now,
					lastActivity: now
				})
				.run();
			return id;
		} catch (e) {
			if (i > 5) throw e;
		}
	}
}

const secret = (id: string, seat: SeatId | '', key: string): string | undefined =>
	db
		.select({ value: t.secret.value })
		.from(t.secret)
		.where(and(eq(t.secret.lobby, id), eq(t.secret.seat, seat), eq(t.secret.key, key)))
		.get()?.value;
const hide = (id: string, seat: SeatId | '', key: string, value: string) =>
	db
		.insert(t.secret)
		.values({ lobby: id, seat, key, value })
		.onConflictDoUpdate({ target: [t.secret.lobby, t.secret.seat, t.secret.key], set: { value } })
		.run();

/** Hidden cards of a world. They follow from one secret number, so taking something back never deals them anew. */
function hidden(id: string): Hidden {
	return {
		order(pack, n) {
			let seed = secret(id, '', 'seed');
			if (!seed) hide(id, '', 'seed', (seed = newToken()));
			return shuffled(seed, pack, n);
		},
		kept: (deal, seat) => {
			const v = secret(id, seat, `god:${deal}`);
			return v === undefined ? null : Number(v);
		},
		orders: (seq, seat) => JSON.parse(secret(id, seat, `orders:${seq}`) ?? 'null')
	};
}
/** The god that an NPC god plays, for its own decisions only. */
export const godFor = (id: string, seat: SeatId) => godOf(get(id)!.state, seat, hidden(id));
/** What this player alone may know. */
function own(lobby: Lobby, seat: SeatId | null): Own | null {
	const s = lobby.state;
	if (!seat) return null;
	const h = hidden(lobby.id);
	const orders: NonNullable<Own['orders']> = {};
	for (const b of Object.values(s.battles)) {
		const given = b.field?.given[seat === b.att ? 'a' : 'd'] ?? 0;
		if (given > 0 && (seat === b.att || seat === b.def)) orders[b.id] = (h.orders(given, seat) ?? {}) as Orders;
	}
	const more = Object.keys(orders).length ? { orders } : {};
	if (!s.gods?.cards[seat]) return more.orders ? { gods: [], kept: 0, ...more } : null;
	const gods = drawn(s, seat, h);
	return { gods, kept: gods.length > 1 ? (h.kept(s.gods.deal, seat) ?? (choosing(s, seat) ? null : 0)) : 0, ...more };
}

/** Runs one command. Everything here is synchronous, so commands of a lobby can never overlap. */
export function run(id: string, seat: SeatId | null, command: Command, receipt?: string) {
	const lobby = get(id);
	if (!lobby) return { ok: false as const, code: 'missing', params: {} };
	if (receipt) {
		const done = db
			.select()
			.from(t.receipt)
			.where(and(eq(t.receipt.lobby, id), eq(t.receipt.id, receipt)))
			.get();
		if (done) return { ok: true as const, seq: lobby.seq };
	}
	if (lobby.seq > MAX_EVENTS) return { ok: false as const, code: 'full', params: {} };
	const now = Date.now();
	const starts = (n: number) => {
		const e = lobby.log[n - 1];
		return e?.seq === n && e.cmd === n && !lobby.gone.has(n);
	};
	const before = lobby.state;
	const result = decide(before, command, {
		seat,
		now,
		seq: lobby.seq + 1,
		d6,
		random,
		hidden: hidden(id),
		invent: invent(random),
		isStart: starts,
		entry: (n) => gist(before.paper ? mend(lobby.log, lobby.gone) : lobby.log, lobby.gone, n)
	});
	if (!result.ok) return result;

	const events = result.events;
	const back = events.filter((e) => e.type === 'undo').map((e) => e.data.from as number);
	let state = result.state;
	db.transaction((tx) => {
		for (const e of events)
			tx.insert(t.event)
				.values({ lobby: id, seq: e.seq, type: e.type, version: e.v, seat: e.seat, body: JSON.stringify(e), at: e.at })
				.run();
		if (receipt) tx.insert(t.receipt).values({ lobby: id, id: receipt, at: now }).run();
		if (command.do === 'keepGod') hide(id, seat!, `god:${before.gods!.deal}`, String(command.n));
		if (command.do === 'orders') {
			const orders = readOrders(before, seat!, command);
			if (orders) hide(id, seat!, `orders:${events[0].seq}`, JSON.stringify(orders));
		}
		if (back.length) {
			const from = Math.min(...back);
			tx.delete(t.snapshot)
				.where(and(eq(t.snapshot.lobby, id), gte(t.snapshot.seq, from)))
				.run();
			const start = base(id, from);
			state = replay(start.state, readEvents(id, start.seq));
		} else if (events.some((e) => e.type === 'round')) {
			tx.insert(t.snapshot)
				.values({ lobby: id, seq: events.at(-1)!.seq, state: JSON.stringify(state) })
				.run();
			const old = tx
				.select({ seq: t.snapshot.seq })
				.from(t.snapshot)
				.where(eq(t.snapshot.lobby, id))
				.orderBy(desc(t.snapshot.seq))
				.offset(5)
				.limit(50)
				.all();
			if (old.length)
				tx.delete(t.snapshot)
					.where(
						and(
							eq(t.snapshot.lobby, id),
							inArray(
								t.snapshot.seq,
								old.map((x) => x.seq)
							)
						)
					)
					.run();
		}
		// Back to a map of its own: the old chronicle goes as well.
		if (before.before && !state.before) past.drop(id);
		const timer = state.phase === 'playing' && state.stage === 'turns' ? state.settings.turns.timer : 0;
		tx.update(t.lobby)
			.set({
				name: state.name,
				status: state.phase,
				// An NPC god alone does not keep a world alive.
				...(seat && state.seats[seat]?.npc ? {} : { lastActivity: now, warnedAt: null }),
				deadline: due(state) ? now + REST : timer ? state.turnAt + timer * 3_600_000 : null
			})
			.where(eq(t.lobby.id, id))
			.run();
	});
	lobby.state = state;
	lobby.seq = events.at(-1)?.seq ?? lobby.seq;
	lobby.log.push(...events.map(slim));
	const forgotten = events.find((e) => e.type === 'forget');
	// Whoever leaves or wants to be forgotten is not mentioned on Discord any more.
	for (const p of Object.values(state.seats))
		if ((p.removed && !before.seats[p.id]?.removed) || (forgotten && p.id === ((command.seat as SeatId) ?? seat)))
			db.update(t.seat).set({ discord: null }).where(eq(t.seat.id, p.id)).run();
	if (forgotten) {
		erase(lobby, (command.seat as SeatId) ?? seat!);
		return { ok: true as const, seq: lobby.seq };
	}
	if (back.length) {
		lobby.gone = voided(lobby.log as GameEvent[]);
		pictures.prune(id, state);
	}
	if (back.length) {
		const left = events.filter((e) => !lobby.gone.has(e.seq)).map((e) => ({ ...e, p: [] }));
		send(lobby, { t: 'back', from: Math.min(...back), state, events: JSON.parse(JSON.stringify(left)) });
		showPictures(id);
	} else send(lobby, { t: 'events', events: JSON.parse(JSON.stringify(events)) });
	if (
		back.length ||
		events.some((e) => ['deal', 'godKept', 'round', 'gods', 'orders', 'field', 'bonuses'].includes(e.type))
	)
		for (const [l, who] of lobby.listeners) if (who) l({ t: 'own', own: own(lobby, who) });
	announce(id, before, state, events);
	wake(id);
	return { ok: true as const, seq: lobby.seq };
}

/** Takes the names a player ever used out of the stored history as well, not only out of the current state. */
function erase(lobby: Lobby, seat: SeatId) {
	const id = lobby.id;
	const now = lobby.state.seats[seat].name;
	const events = readEvents(id);
	const names = new Set<string>();
	for (const e of events)
		for (const [path, value] of e.p) {
			if (path === `seats.${seat}`) names.add((value as { name: string }).name);
			if (path === `seats.${seat}.name`) names.add(value as string);
		}
	names.delete(now);
	const clean = (v: unknown): unknown => {
		if (typeof v === 'string') {
			if (names.has(v)) return now;
			// Cults created on their own carry the name of their god.
			for (const n of names)
				if (v.endsWith(`– Kult von ${n}`) || v.endsWith(`– Cult of ${n}`)) return v.slice(0, -n.length) + now;
			return v;
		}
		if (Array.isArray(v)) return v.map(clean);
		if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]));
		return v;
	};
	db.transaction((tx) => {
		for (const e of events) {
			const old = JSON.stringify(e);
			const body = JSON.stringify(clean(e));
			if (body !== old)
				tx.update(t.event)
					.set({ body })
					.where(and(eq(t.event.lobby, id), eq(t.event.seq, e.seq)))
					.run();
		}
		// Saved states are only a shortcut and are written again after the next round.
		tx.delete(t.snapshot).where(eq(t.snapshot.lobby, id)).run();
	});
	pictures.dropOf(id, seat);
	const cleaned = readEvents(id);
	lobby.state = replay(base(id).state, cleaned);
	lobby.log = cleaned.map(slim);
	send(lobby, { t: 'reload' });
}

function send(lobby: Lobby, m: StreamMessage) {
	for (const l of lobby.listeners.keys()) l(m);
}
export function broadcast(id: string, m: StreamMessage) {
	const l = open.get(id);
	if (l) send(l, m);
}
/** Tells everyone which pictures there are now. */
export function showPictures(id: string) {
	const { on, site, list } = pictures.pictures(id, null);
	broadcast(id, { t: 'pictures', on, site, list });
}
export const present = (id: string): SeatId[] => [
	...new Set([...(open.get(id)?.listeners.values() ?? [])].filter((x): x is string => !!x))
];

/** A visit by a player also keeps a world alive (D-30). Written at most once a day. */
export function visited(id: string, now = Date.now()) {
	db.update(t.lobby)
		.set({ lastActivity: now, warnedAt: null })
		.where(and(eq(t.lobby.id, id), lt(t.lobby.lastActivity, now - 86_400_000)))
		.run();
}
/** Whoever is connected sees everything as it happens. */
function saw(seat: SeatId, seq: number) {
	db.update(t.seat).set({ seen: seq, seenAt: Date.now() }).where(eq(t.seat.id, seat)).run();
}
export function listen(id: string, seat: SeatId | null, since: number, fn: Listener): () => void {
	const lobby = get(id)!;
	lobby.listeners.set(fn, seat);
	if (since < lobby.seq) {
		const missed = readEvents(id, since);
		fn(missed.some((e) => e.type === 'undo') ? { t: 'reload' } : { t: 'events', events: missed });
	}
	if (seat) {
		fn({ t: 'own', own: own(lobby, seat) });
		saw(seat, lobby.seq);
	}
	wake(id);
	send(lobby, { t: 'presence', seats: present(id) });
	return () => {
		if (lobby.listeners.delete(fn) && seat) saw(seat, lobby.seq);
		lobby.used = Date.now();
		send(lobby, { t: 'presence', seats: present(id) });
	};
}

/** Everything a browser needs to show the lobby. Without a seat there is nothing secret in it. */
export function view(id: string, seat: SeatId | null) {
	const lobby = get(id)!;
	const lines = db
		.select()
		.from(t.chat)
		.where(eq(t.chat.lobby, id))
		.orderBy(desc(t.chat.id))
		.limit(1500)
		.all()
		.reverse();
	const last = seat ? db.select().from(t.seat).where(eq(t.seat.id, seat)).get() : undefined;
	return {
		// Whoever is connected misses nothing, however long ago they came.
		seen:
			seat && present(id).includes(seat)
				? { seq: lobby.seq, at: Date.now() }
				: last?.seenAt
					? { seq: last.seen, at: last.seenAt }
					: null,
		state: lobby.state,
		seq: lobby.seq,
		log: lobby.log.filter((e) => !lobby.gone.has(e.seq) && known(e)),
		chat: lines.filter((x) => !x.hidden).map(line),
		present: present(id),
		own: own(lobby, seat),
		pictures: pictures.pictures(id, seat)
	};
}
export const line = (x: typeof t.chat.$inferSelect): ChatLine => ({
	id: x.id,
	seat: x.seat,
	event: x.event,
	text: x.text,
	at: x.at
});

/** Complete history, for the time slider and the world file. */
export function history(id: string) {
	const l = db.select().from(t.lobby).where(eq(t.lobby.id, id)).get()!;
	return { start: newGame(l.name, l.language as Lang), events: readEvents(id) };
}

export function addSeat(id: string, language: Lang): { seat: SeatId; token: string } {
	const seat = 's' + newId();
	const token = newToken();
	db.insert(t.seat)
		.values({ id: seat, lobby: id, tokenHash: hash(token), language, createdAt: Date.now() })
		.run();
	return { seat, token };
}
export function dropSeat(seat: SeatId) {
	db.delete(t.seat).where(eq(t.seat.id, seat)).run();
}
/** A new link for a seat. The old one stops working immediately. */
export function renew(id: string, seat: SeatId): string | null {
	const token = newToken();
	const r = db
		.update(t.seat)
		.set({ tokenHash: hash(token) })
		.where(and(eq(t.seat.id, seat), eq(t.seat.lobby, id)))
		.run();
	return r.changes ? token : null;
}
export function seatOf(id: string, token: string | undefined): SeatId | null {
	if (!token) return null;
	return (
		db
			.select({ id: t.seat.id })
			.from(t.seat)
			.where(and(eq(t.seat.lobby, id), eq(t.seat.tokenHash, hash(token))))
			.get()?.id ?? null
	);
}
export const lastSeq = (id: string): number =>
	db.select({ seq: t.event.seq }).from(t.event).where(eq(t.event.lobby, id)).orderBy(desc(t.event.seq)).limit(1).get()
		?.seq ?? 0;
export const row = (id: string) => db.select().from(t.lobby).where(eq(t.lobby.id, id)).get();
export const byCode = (code: string) => db.select().from(t.lobby).where(eq(t.lobby.code, code.toUpperCase())).get();
export const byReadToken = (token: string) => db.select().from(t.lobby).where(eq(t.lobby.readToken, token)).get();

/** Counts a world for the public numbers. Reads it from the database, so that nothing stays in memory. */
export function count(id: string): { seq: number; tally: Tally | null } {
	const events = readEvents(id);
	const from = base(id);
	const state = replay(
		from.state,
		events.filter((e) => e.seq > from.seq)
	);
	const gone = voided(events);
	return {
		seq: events.at(-1)?.seq ?? 0,
		tally: tally(
			state,
			events.filter((e) => !gone.has(e.seq))
		)
	};
}

export function remove(id: string) {
	broadcast(id, { t: 'gone' });
	let sums: Sums | undefined;
	try {
		if (row(id)?.practice === false) sums = count(id).tally?.sums;
	} catch (e) {
		// Deleting must always work, even if a world can no longer be counted.
		console.error('count', e);
	}
	db.transaction((tx) => {
		bury(sums);
		tx.delete(t.lobby).where(eq(t.lobby.id, id)).run();
	});
	open.delete(id);
	rest(id);
}

/** Frees memory of lobbies nobody is looking at. */
export function sweep() {
	const old = Date.now() - 10 * 60_000;
	for (const [id, l] of open) if (!l.listeners.size && l.used < old) open.delete(id);
	db.delete(t.receipt)
		.where(lt(t.receipt.at, Date.now() - 86_400_000))
		.run();
}
export const closeAll = () => {
	for (const l of open.values()) send(l, { t: 'bye' });
};
