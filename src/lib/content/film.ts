import type { Game, GameEvent } from '#lib/engine/index.ts';
import { WEIGHT } from './recap.ts';

/** The world at the end of a round, and what happened in it. */
export interface Moment {
	round: number;
	age: number;
	year: number;
	events: GameEvent[];
	state: Game;
}
/** Ages stand above the map anyway, and the end has words of its own. */
const SHOWN = ['age', 'end'];
export const INTRO = 2;
export const OUTRO = 2.5;

export interface Script {
	/** Which moments are shown, and from which second. */
	scenes: { moment: Moment; from: number }[];
	/** Headlines, each with the state in which they were written. */
	lines: { from: number; to: number; event: GameEvent; state: Game }[];
	/** When the last scene has been shown and the closing words begin. */
	end: number;
}
/** Spreads a whole history over a number of seconds. Long games skip rounds, but never the last one. */
export function script(past: Moment[], seconds: number): Script {
	const time = seconds - INTRO - OUTRO;
	const n = Math.min(past.length, Math.floor(time / 0.45));
	const step = n > 1 ? (past.length - 1) / (n - 1) : 0;
	const chosen = Array.from({ length: n }, (_, i) => Math.round(i * step));
	const each = time / n;
	const scenes = chosen.map((k, i) => ({ moment: past[k], from: INTRO + i * each }));
	// Nobody can read faster than one headline in two and a half seconds.
	const slots = Math.min(n, Math.floor(time / 2.5));
	const lines: Script['lines'] = [];
	for (let i = 0; i < slots; i++) {
		const [a, b] = [Math.floor((i * n) / slots), Math.floor(((i + 1) * n) / slots)];
		// Rounds that are not shown still tell their news.
		const list = past
			.slice(a ? chosen[a - 1] + 1 : 0, chosen[b - 1] + 1)
			.flatMap((m) => m.events.map((event) => ({ event, state: m.state })))
			.filter((x) => WEIGHT[x.event.type] && !SHOWN.includes(x.event.type));
		if (!list.length) continue;
		const best = list.reduce((x, y) => (WEIGHT[y.event.type] > WEIGHT[x.event.type] ? y : x));
		lines.push({ from: INTRO + a * each, to: INTRO + b * each, ...best });
	}
	return { scenes, lines, end: seconds - OUTRO };
}
/** The last moment of every age. */
export const ages = (past: Moment[]): Moment[] => past.filter((m, i) => past[i + 1]?.age !== m.age);
