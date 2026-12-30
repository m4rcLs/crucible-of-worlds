import { TABLE, type Game, type Ref, type SeatId, type Thingy } from '#lib/engine/index.ts';
import type { LogEntry } from '#lib/shared.ts';
import { concerns } from './lore.ts';

/** How much an entry matters to someone who comes back. What is missing here is only counted. */
export const WEIGHT: Record<string, number> = {
	...{ age: 60, end: 60, gods: 45, reopen: 45 },
	...{ outcome: 50, fate: 50, catastrophe: 50, duel: 45, clash: 30, attackEmpty: 40 },
	...{ undo: 32 },
	...{ omenEnd: 42, omenAverted: 34, omenMove: 22, omenUse: 18 },
	...{ war: 40, alliance: 35, peace: 40, declare: 35, challenge: 35 },
	...{
		race: 30,
		subrace: 28,
		city: 25,
		avatar: 28,
		order: 24,
		artifact: 24,
		relicFound: 30,
		resurrect: 34,
		prophecyTrue: 26,
		epilogue: 26
	},
	...{ event: 20, eventAlign: 20, eventMark: 20, eventSize: 20, build: 14, army: 16, prophecy: 14, landmark: 12 },
	...{ align: 12, settle: 10, advance: 12, grow: 10, take: 14, give: 14, retreat: 14, level: 10 },
	...{ land: 8, climate: 7, river: 8, alignLand: 9, spread: 6, raceDeed: 10, cityDeed: 10, orderDeed: 10 },
	...{ avatarDeed: 12, avatarMove: 6, orderMove: 6, march: 8, reform: 6, goal: 6 }
};

/** Everything a player created, whether it still exists or not. */
export function creations(s: Game, me: SeatId): { ref: Ref; name: string }[] {
	return Object.entries(TABLE).flatMap(([kind, table]) =>
		Object.values(s[table as 'races'])
			.filter((x: any) => x.by === me || x.creators?.includes(me))
			.map((x) => ({ ref: { t: kind as Thingy, id: x.id }, name: x.name }))
	);
}
export interface Recap {
	/** The most important entries, oldest first. */
	lines: { e: LogEntry; mine: boolean }[];
	more: number;
	rounds: number;
}
/** What the others did since an entry this player still saw. */
export function recap(s: Game, log: LogEntry[], me: SeatId, since: number, most = 7): Recap {
	const own = creations(s, me);
	const news = log.filter((e) => e.seq > since && e.seat !== me && WEIGHT[e.type]);
	const rated = news.map((e) => {
		const mine = own.some((x) => concerns(e, x.ref, x.name));
		return { e, mine, weight: WEIGHT[e.type] + (mine ? 100 : 0) };
	});
	const lines = rated
		// Among equals, the latest news counts more.
		.sort((a, b) => b.weight - a.weight || b.e.seq - a.e.seq)
		.slice(0, most)
		.sort((a, b) => a.e.seq - b.e.seq)
		.map(({ e, mine }) => ({ e, mine }));
	return {
		lines,
		more: news.length - lines.length,
		rounds: log.filter((e) => e.seq > since && e.type === 'round').length
	};
}
