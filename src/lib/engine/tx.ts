import type { Action, Context, Game, GameEvent, Hidden, Patch, SeatId } from './types.ts';
import { ENGINE_VERSION } from './types.ts';
import { watch } from './watch.ts';

/** A command that the rules do not allow, with a code the interface can translate. */
export class Reject extends Error {
	code: string;
	params: Record<string, any>;
	constructor(code: string, params: Record<string, any> = {}) {
		super(code);
		this.code = code;
		this.params = params;
	}
}

export function need(ok: unknown, code: string, params?: Record<string, any>): asserts ok {
	if (!ok) throw new Reject(code, params);
}

/** Applies patches without changing the old state. `own` holds objects already copied and safe to write. */
export function patch(state: Game, patches: Patch[], own = new WeakSet<object>()): Game {
	const copy = (o: any) => {
		if (own.has(o)) return o;
		const c = Array.isArray(o) ? o.slice() : { ...o };
		own.add(c);
		return c;
	};
	const root: any = copy(state);
	for (const change of patches) {
		const parts = change[0].split('.');
		let at = root;
		for (let i = 0; i < parts.length - 1; i++) {
			const next = at[parts[i]];
			if (next === null || typeof next !== 'object') throw new Error(`Bad patch path ${change[0]}`);
			at = at[parts[i]] = copy(next);
		}
		const last = parts[parts.length - 1];
		if (change.length === 1) delete at[last];
		else at[last] = change[1];
	}
	return root;
}

export function evolve(state: Game, event: GameEvent): Game {
	return event.p.length ? patch(state, event.p) : state;
}

/** Events taken back by a later undo or rollback. */
export function voided(events: GameEvent[]): Set<number> {
	const out = new Set<number>();
	const ranges = events.filter((e) => e.type === 'undo').map((e) => [e.data.from as number, e.seq] as const);
	if (!ranges.length) return out;
	for (const e of events) if (!e.keep && ranges.some(([from, to]) => e.seq >= from && e.seq < to)) out.add(e.seq);
	return out;
}

/** What a command did, in one entry, and how many steps it and everything after it are. */
export function gist(log: Omit<GameEvent, 'p'>[], gone: Set<number>, cmd: number) {
	const all = log.slice(cmd - 1).filter((e) => !gone.has(e.seq));
	const main = all.find((e) => e.cmd === cmd && !e.data.quiet) ?? all[0];
	if (!main) return undefined;
	const { type, seat, age, round, year, data } = main;
	const { story: _story, fed: _fed, ...rest } = data;
	// Votes and small matters in between are no steps to a reader.
	const deeds = all.filter((e) => !e.keep && !e.data.quiet && !/^vote/.test(e.type));
	const steps = Math.max(1, new Set(deeds.map((e) => e.cmd)).size);
	return {
		what: { type, seat, age, round, year, data: rest },
		steps,
		/** Whose deeds these are, and whether a round began in between. */
		seats: [...new Set(deeds.flatMap((e) => e.seat ?? []))],
		round: all.some((e) => e.type === 'round')
	};
}

/** State after all events. `from` can be a snapshot that is older than everything taken back. */
export function replay(from: Game, events: GameEvent[]): Game {
	const gone = voided(events);
	const own = new WeakSet<object>();
	let s = from;
	for (const e of events) if (!gone.has(e.seq) && e.p.length) s = patch(s, e.p, own);
	return s;
}

/** Collects what one command changes. Reads always see the changes made so far. */
export class Tx {
	s: Game;
	events: GameEvent[] = [];
	ctx: Context;
	/** What is being carried out right now, and for whom. */
	action: { seat: SeatId; a: Action } | null = null;
	private open: Patch[] = [];
	/** State at the last record, to compare with. */
	private last: Game;
	private rolled = false;

	constructor(state: Game, ctx: Context) {
		this.s = this.last = state;
		this.ctx = ctx;
	}
	get hidden(): Hidden {
		if (!this.ctx.hidden) throw new Error('Only the server knows the hidden cards');
		return this.ctx.hidden;
	}

	set(path: string, value: unknown) {
		const p: Patch = value === undefined ? [path] : [path, value];
		// Always copies, so a state or object read earlier in the command never changes behind its reader's back.
		this.s = patch(this.s, [p]);
		this.open.push(p);
	}
	remove(path: string) {
		this.set(path, undefined);
	}
	id(prefix: string): string {
		const n = this.s.nextId;
		this.set('nextId', n + 1);
		return prefix + n;
	}
	roll(dice: number): number[] {
		this.rolled = true;
		return Array.from({ length: dice }, () => this.ctx.d6());
	}
	random(): number {
		this.rolled = true;
		return this.ctx.random();
	}

	/** Records what happened, together with all changes since the last record. */
	log(type: string, data: Record<string, any> = {}, opt: { keep?: boolean; seat?: string | null } = {}): GameEvent {
		const seat = opt.seat === undefined ? this.ctx.seat : opt.seat;
		watch(this, type, data, this.last, seat);
		this.last = this.s;
		const e: GameEvent = {
			seq: this.ctx.seq + this.events.length,
			v: ENGINE_VERSION,
			type,
			seat,
			cmd: this.ctx.seq,
			at: this.ctx.now,
			age: this.s.age,
			round: this.s.round,
			year: this.s.year,
			data,
			p: this.open
		};
		if (this.rolled) e.dice = true;
		if (opt.keep) e.keep = true;
		this.open = [];
		this.rolled = false;
		this.events.push(e);
		return e;
	}

	finish(): GameEvent[] {
		if (this.open.length) {
			const last = this.events.at(-1);
			if (last) {
				last.p = [...last.p, ...this.open];
				if (this.rolled) last.dice = true;
				this.open = [];
			} else this.log('change');
		}
		return this.events;
	}
	get hasDice() {
		return this.rolled || this.events.some((e) => e.dice);
	}
}
