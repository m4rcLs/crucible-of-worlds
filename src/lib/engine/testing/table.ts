import {
	acting,
	decide,
	evolve,
	gist,
	mend,
	newGame,
	readOrders,
	replay,
	seeded,
	voided,
	type Command,
	type Game,
	type GameEvent,
	type Hidden
} from '../index.ts';

/** A lobby in memory: does what the server does, with repeatable dice. */
export class Table {
	start: Game;
	state: Game;
	events: GameEvent[] = [];
	now = 1000;
	random: () => number;
	/** Gods the players kept, as the server would store them. */
	kept: Record<string, number> = {};
	/** Orders given in battles, as the server would store them. */
	orders: Record<string, string> = {};
	hidden: Hidden;
	/** Dice to use next, before random ones. */
	dice: number[] = [];

	constructor(seed = 1, names = ['a', 'b', 'c']) {
		this.random = seeded(seed);
		this.hidden = {
			order: (pack, n) => {
				let h = seed;
				for (const c of pack) h = (h * 31 + c.charCodeAt(0)) >>> 0;
				const rnd = seeded(h);
				const list = Array.from({ length: n }, (_, i) => i);
				for (let i = n - 1; i > 0; i--) {
					const j = Math.floor(rnd() * (i + 1));
					[list[i], list[j]] = [list[j], list[i]];
				}
				return list;
			},
			kept: (deal, seat) => this.kept[`${deal}:${seat}`] ?? null,
			orders: (seq, seat) => JSON.parse(this.orders[`${seq}:${seat}`] ?? 'null')
		};
		this.start = this.state = newGame('Test', 'en');
		for (const n of names) this.must(n, { do: 'join', name: n.toUpperCase() });
	}
	send(seat: string | null, command: Command) {
		const seq = this.events.length + 1;
		const gone = voided(this.events);
		const result = decide(this.state, command, {
			seat,
			now: this.now,
			seq,
			d6: () => this.dice.shift() ?? 1 + Math.floor(this.random() * 6),
			random: this.random,
			hidden: this.hidden,
			invent: (kind, _style, _lang, used) => `${kind} ${used.length}`,
			isStart: (n) => this.events.some((e) => e.cmd === n && e.seq === n) && !gone.has(n),
			entry: (n) => gist(this.state.paper ? mend(this.events, gone) : this.events, gone, n)
		});
		if (!result.ok) return result;
		if (command.do === 'keepGod') this.kept[`${this.state.gods!.deal}:${seat}`] = command.n;
		if (command.do === 'orders') this.orders[`${seq}:${seat}`] = JSON.stringify(readOrders(this.state, seat!, command));
		// What goes through the database is JSON.
		const events = JSON.parse(JSON.stringify(result.events)) as GameEvent[];
		this.events.push(...events);
		this.state = events.some((e) => e.type === 'undo')
			? replay(this.start, this.events)
			: events.reduce(evolve, this.state);
		return result;
	}
	must(seat: string | null, command: Command) {
		const r = this.send(seat, command);
		if (!r.ok) throw new Error(`${JSON.stringify(command)} → ${r.code} ${JSON.stringify(r.params)}`);
		return r;
	}
	begin(settings: [string, unknown][] = [], gen: object = {}) {
		this.must('a', { do: 'setting', values: [['map.w', 12], ['map.h', 10], ...settings] });
		this.must('a', { do: 'gen', seed: 5, template: 'one', land: 70, ...gen });
		while (this.state.phase !== 'playing') this.must('a', { do: 'advance' });
		return this;
	}
	get turn() {
		return this.state.order[this.state.active];
	}
	/** Ends turns until it is this player's turn. */
	until(seat: string) {
		let n = 0;
		while (this.turn !== seat || this.state.stage !== 'turns') {
			if (this.state.stage === 'battles') this.settle();
			else this.must(this.turn, { do: 'endTurn' });
			if (n++ > 50) throw new Error('never');
		}
	}
	settle() {
		for (const b of Object.values(this.state.battles))
			this.must(
				'a',
				b.phase === 'choice'
					? { do: 'decide', battle: b.id, force: true }
					: { do: b.kind === 'field' ? 'finish' : 'agree', battle: b.id, force: true }
			);
	}
	nextRound() {
		const r = this.state.round;
		while (this.state.round === r && this.state.phase === 'playing') {
			if (this.state.stage === 'battles') this.settle();
			else this.must(acting(this.state)[0], { do: 'endTurn' });
		}
	}
	/** Sets something directly, as a shortcut in tests. */
	give(seat: string, power: number) {
		const e: GameEvent = {
			seq: this.events.length + 1,
			v: 1,
			type: 'change',
			seat: null,
			cmd: this.events.length + 1,
			at: 0,
			age: 0,
			round: 0,
			year: 0,
			data: {},
			p: [[`seats.${seat}.power`, power]]
		};
		this.events.push(e);
		this.state = evolve(this.state, e);
	}
	landHexes() {
		return this.state.map!.terrain.map((t, i) => (t === 'grass' ? i : -1)).filter((i) => i >= 0);
	}
}
