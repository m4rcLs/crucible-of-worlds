import { createContext } from 'svelte';
import {
	acting,
	activeSeat,
	evolve,
	members,
	mended,
	people,
	together,
	turnOf,
	type Command,
	type Game,
	type GameEvent,
	type Ref,
	type SeatId
} from '#lib/engine/index.ts';
import { reject } from '#lib/content/chronicle.ts';
import { t } from '#lib/i18n.ts';
import {
	known,
	type ChatLine,
	type LogEntry,
	type MapRef,
	type Own,
	type Pictures,
	type StreamMessage
} from '#lib/shared.ts';
import { keep } from './keep.ts';
import { prefs } from './prefs.svelte.ts';
import { refusal } from './points.ts';
import { toast } from './toast.svelte.ts';

export interface Snapshot {
	state: Game;
	seq: number;
	log: LogEntry[];
	chat: ChatLine[];
	present: SeatId[];
	me: SeatId | null;
	code: string | null;
	warned: number | null;
	own: Own | null;
	/** What this player saw last, and when. */
	seen: { seq: number; at: number } | null;
	pictures: Pictures;
}
/** Half an hour. Whoever only reloads the page has missed nothing. */
const AWAY = 1_800_000;
/** How long a pointer stays after its last movement. */
const LINGER = 3000;
export interface Spot {
	x: number;
	y: number;
	/** Goes up when the pointer appears or taps, for the ring around it. */
	ring: number;
}
type Result = { ok: true } | { ok: false; code: string };

export async function api(path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', data?: unknown): Promise<any> {
	const r = await fetch(path, {
		method,
		headers: { 'content-type': 'application/json', accept: 'application/json' },
		body: method === 'GET' ? undefined : JSON.stringify(data ?? {})
	});
	const out = await r.json().catch(() => ({}));
	if (!r.ok) throw Object.assign(new Error(out.message ?? r.statusText), { status: r.status });
	return out;
}

/** The world as this browser knows it, kept up to date by the server. */
export class Lobby {
	readonly id: string;
	/** The world as the server sends it. */
	private world = $state.raw<Game>(null!);
	private entries = $state.raw<LogEntry[]>([]);
	/** The chronicle, with everything that was corrected later. */
	log = $derived(mended(this.entries));
	chat = $state.raw<ChatLine[]>([]);
	present = $state.raw<SeatId[]>([]);
	me = $state<SeatId | null>(null);
	code = $state<string | null>(null);
	warned = $state<number | null>(null);
	/** Only for this player: the god drawn in this age. */
	own = $state.raw<Own | null>(null);
	/** Set when the player comes back after a while. */
	away = $state.raw<{ seq: number; at: number } | null>(null);
	pictures = $state.raw<Pictures>({ on: false, site: false, list: {}, agreed: false });
	online = $state(true);
	gone = $state(false);
	busy = $state(false);
	/** Events that just arrived, for dice and announcements. */
	fresh = $state.raw<GameEvent[]>([]);
	/** Where players point at the map right now. */
	pointers = $state.raw<Record<SeatId, Spot>>({});
	private fading = new Map<SeatId, ReturnType<typeof setTimeout>>();
	private next: { x: number; y: number; tap: boolean } | null = null;
	private sending = false;
	/** The world with the own turn, which matters when everyone plays at once. */
	s = $derived(turnOf(this.world, this.me));
	seq = 0;
	private source: EventSource | null = null;
	private closed = false;

	mine = $derived(!!this.me && activeSeat(this.s) === this.me);
	/** Who can act now, and whether that is everyone at once. */
	acting = $derived(acting(this.s));
	together = $derived(together(this.s));
	/** The others who still play this round. */
	waiting = $derived(this.acting.filter((id) => id !== this.me));
	seat = $derived(this.me ? this.s.seats[this.me] : undefined);
	isHost = $derived(!!this.me && this.s.host === this.me);
	isLead = $derived(!!this.me && (this.s.host === this.me || this.s.gm === this.me));
	members = $derived(members(this.s));
	/** Members with a person behind them. */
	people = $derived(people(this.s));

	constructor(id: string, first: Snapshot) {
		this.id = id;
		this.take(first);
	}
	private take(x: Snapshot) {
		this.world = x.state;
		this.seq = x.seq;
		this.entries = x.log;
		this.chat = x.chat;
		this.present = x.present;
		this.me = x.me;
		this.code = x.code;
		this.warned = x.warned;
		this.own = x.own;
		this.pictures = x.pictures;
		if (x.seen && Date.now() - x.seen.at > AWAY && x.seen.seq < x.seq) this.away = x.seen;
		prefs.visit(this.id, x.state.name);
	}
	/** Address of the picture of a creation. It changes with the picture. */
	picture(ref: Ref | MapRef): string | undefined {
		const v = this.pictures.list[`${ref.t}:${ref.id}`];
		return v && this.url(`picture/${ref.t}:${ref.id}?v=${v}`);
	}
	/** All of them, by creation. */
	album = $derived(
		Object.fromEntries(Object.entries(this.pictures.list).map(([k, v]) => [k, `/api/l/${this.id}/picture/${k}?v=${v}`]))
	);
	private url = (p: string) => `/api/l/${this.id}/${p}`;

	connect() {
		this.closed = false;
		this.source?.close();
		const es = new EventSource(this.url('stream') + `?since=${this.seq}`);
		this.source = es;
		es.onopen = () => (this.online = true);
		es.onmessage = (e) => this.receive(JSON.parse(e.data));
		es.onerror = () => {
			this.online = false;
			// After an error answer the browser gives up by itself, so a new connection is needed.
			if (es.readyState === EventSource.CLOSED && !this.closed)
				setTimeout(() => !this.closed && this.reload().finally(() => this.connect()), 3000);
		};
	}
	close() {
		this.closed = true;
		this.source?.close();
	}
	async reload() {
		try {
			this.take(await api(this.url('state')));
			this.online = true;
		} catch (e: any) {
			if (e.status === 404) this.gone = true;
			else this.online = false;
		}
	}
	private receive(m: StreamMessage) {
		switch (m.t) {
			case 'events': {
				const next = m.events.filter((e) => e.seq > this.seq);
				if (!next.length) return;
				if (next[0].seq !== this.seq + 1) return void this.reload();
				let s = this.world;
				for (const e of next) s = evolve(s, e);
				this.world = s;
				this.seq = next.at(-1)!.seq;
				this.entries = [...this.entries, ...next.filter(known).map(({ p: _p, ...rest }) => rest)];
				this.fresh = next;
				if (s.name !== prefs.worlds[0]?.name) prefs.visit(this.id, s.name);
				return;
			}
			case 'back': {
				const last = m.events.at(-1)!.seq;
				if (last <= this.seq) return;
				if (m.events[0].cmd !== this.seq + 1) return void this.reload();
				// The rest of the world stays the very same, so nothing on the page starts anew.
				this.world = keep(this.world, m.state);
				this.seq = last;
				this.entries = [
					...this.entries.filter((e) => e.keep || e.seq < m.from),
					...m.events.filter(known).map(({ p: _p, ...rest }) => rest)
				];
				this.fresh = m.events;
				return;
			}
			case 'own':
				this.own = m.own;
				return;
			case 'pictures':
				this.pictures = { ...this.pictures, on: m.on, site: m.site, list: m.list };
				return;
			case 'reload':
				return void this.reload();
			case 'chat':
				if (!this.chat.some((x) => x.id === m.line.id)) this.chat = [...this.chat, m.line];
				return;
			case 'hide':
				this.chat = this.chat.filter((x) => x.id !== m.id);
				return;
			case 'presence':
				this.present = m.seats;
				return;
			case 'point':
				if (m.seat !== this.me) this.mark(m.seat, m.x, m.y, m.tap);
				return;
			case 'gone':
				this.gone = true;
				this.close();
				return;
		}
	}

	private mark(seat: SeatId, x: number, y: number, tap: boolean) {
		const old = this.pointers[seat];
		this.pointers = { ...this.pointers, [seat]: { x, y, ring: (old?.ring ?? 0) + (tap || !old ? 1 : 0) } };
		clearTimeout(this.fading.get(seat));
		this.fading.set(
			seat,
			setTimeout(() => {
				const { [seat]: _, ...rest } = this.pointers;
				this.pointers = rest;
			}, LINGER)
		);
	}
	/** Shows everyone a place on the map. Only the newest place is sent, and one at a time. */
	point(x: number, y: number, tap = false) {
		if (!this.me) return;
		this.mark(this.me, x, y, tap);
		this.next = { x, y, tap: tap || !!this.next?.tap };
		void this.pass();
	}
	private async pass() {
		if (this.sending) return;
		this.sending = true;
		while (this.next) {
			const now = this.next;
			this.next = null;
			// A lost pointer is not worth a message.
			await api(this.url('point'), 'POST', now).catch(() => {});
			await new Promise((f) => setTimeout(f, 80));
		}
		this.sending = false;
	}

	/** Sends a command. The same id is used when it has to be sent again, so it can never count twice. */
	async run(command: Command, quiet = false): Promise<Result> {
		const id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
		this.busy = true;
		try {
			for (let i = 0; ; i++) {
				try {
					const r = await api(this.url('cmd'), 'POST', { id, command });
					if (!r.ok) {
						if (!quiet) toast(reject(r.code, refusal(r.code, r.params)), true);
						return r;
					}
					// The change normally arrives by the live connection. If not, fetch it.
					setTimeout(() => this.seq < r.seq && this.reload(), this.online ? 1200 : 0);
					return { ok: true };
				} catch (e: any) {
					if (e.status === 403 || e.status === 404) {
						await this.reload();
						return { ok: false, code: 'missing' };
					}
					if (i >= 4) {
						toast(t(e.status === 429 ? 'too_fast' : 'offline'), true);
						return { ok: false, code: 'offline' };
					}
					await new Promise((f) => setTimeout(f, 400 * 2 ** i));
				}
			}
		} finally {
			this.busy = false;
		}
	}
	async say(text: string, event: number | null = null) {
		try {
			await api(this.url('chat'), 'POST', { text, event });
			return true;
		} catch (e: any) {
			toast(t(e.message === 'muted' ? 'chat_muted' : e.status === 429 ? 'too_fast' : 'offline'), true);
			return false;
		}
	}
	unsay = (id: number) => api(this.url(`chat?id=${id}`), 'DELETE').catch(() => {});
}

export const [getLobby, setLobby] = createContext<Lobby>();
