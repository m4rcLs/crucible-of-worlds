import type { Game, SeatId } from '#lib/engine/index.ts';
import type { LogEntry } from '#lib/shared.ts';
import { concerns } from './lore.ts';
import { creations } from './recap.ts';

/** Story questions: what an entry is about, and how many questions there are. Texts: ask_<topic>_<number>. */
export const TOPICS = {
	land: 5,
	climate: 5,
	race: 5,
	city: 5,
	work: 5,
	artifact: 5,
	order: 5,
	avatar: 5,
	war: 5,
	battle: 5,
	death: 5,
	ruin: 5,
	peace: 5,
	turning: 5
} as const;
export type Topic = keyof typeof TOPICS;
const ABOUT: Record<string, Topic> = {
	...{ land: 'land', river: 'land', landmark: 'land', climate: 'climate' },
	...{ race: 'race', settle: 'race', city: 'city', grow: 'city', build: 'work', advance: 'work' },
	...{ artifact: 'artifact', order: 'order', avatar: 'avatar', avatarDeed: 'avatar', orderDeed: 'order' },
	...{ war: 'war', army: 'war', outcome: 'battle', duel: 'battle', fate: 'death', catastrophe: 'ruin' },
	...{ alliance: 'peace', peace: 'peace', align: 'turning', alignLand: 'turning' }
} as Record<string, Topic>;
/** The more there is to tell, the likelier it is asked about. */
const RANK: Topic[] = [
	...(['death', 'ruin', 'battle', 'peace', 'war', 'artifact', 'avatar'] as const),
	...(['race', 'order', 'city', 'turning', 'work', 'land', 'climate'] as const)
];

export interface Question {
	e: LogEntry;
	key: string;
	/** Somebody else did this to a creation of the player. */
	foreign: boolean;
}
/** A question about what just happened that this world has not heard yet. */
export function question(
	s: Game,
	events: LogEntry[],
	me: SeatId,
	asked: (key: string) => boolean,
	dice = Math.random
): Question | null {
	const own = creations(s, me);
	const list = events
		.filter((e) => ABOUT[e.type] && !e.data.story && !e.data.quiet)
		.map((e) => ({ e, foreign: e.seat !== me, topic: ABOUT[e.type] }))
		.filter((x) => !x.foreign || own.some((y) => concerns(x.e, y.ref, y.name)))
		.sort((a, b) => RANK.indexOf(a.topic) - RANK.indexOf(b.topic));
	for (const { e, foreign, topic } of list) {
		const left = Array.from({ length: TOPICS[topic] }, (_, i) => `ask_${topic}_${i + 1}`).filter((k) => !asked(k));
		if (left.length) return { e, foreign, key: left[Math.floor(dice() * left.length)] };
	}
	return null;
}
