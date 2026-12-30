import type { Temper } from '#lib/engine/catalog.ts';
import type { CostKey } from '#lib/engine/settings.ts';
import { FATES, LOOSE, PREVENT, priceOf, TABLE, TARGETS, type Game, type Ref, type SeatId } from '#lib/engine/index.ts';

/*
 * NPC gods and the Director for a game on paper: two dice and a line of a table.
 * The app rolls on the same tables that can be printed (/table).
 */

/** A power and what is done with it, such as "commandRace:war". */
export type Line = CostKey | `${CostKey}:${string}`;
/** The first line belongs to a 2, the last one to a 12. */
const rows = (list: string) => list.split(' ') as Line[];
export const FIRST = 2;

/** What an NPC god does, by temperament and age. */
export const ROLLS: Record<Temper, [Line[], Line[], Line[]]> = {
	shaper: [
		rows(
			'catastrophe createRace purifyLand shapeClimate shapeLand shapeLand shapeLand shapeClimate corruptLand event createAvatar'
		),
		rows(
			'catastrophe createOrder commandCity:build createRace shapeLand commandRace:settle shapeClimate commandRace:city advanceRace event createAvatar'
		),
		rows(
			'catastrophe shapeLand createOrder commandCity:build shapeClimate commandRace:settle commandCity:build commandRace:city advanceCity event createAvatar'
		)
	],
	mother: [
		rows(
			'event createAvatar createRace purifyLand shapeLand shapeLand shapeClimate purifyLand createRace createOrder commandRace:city'
		),
		rows(
			'createAvatar event commandRace:peace createSubrace commandRace:city createRace commandRace:settle purifyRace commandRace:alliance createOrder commandCity:build'
		),
		rows(
			'createAvatar event createOrder commandRace:settle commandRace:peace commandRace:city commandRace:alliance purifyRace commandCity:build purifyCity advanceRace'
		)
	],
	smith: [
		rows(
			'event createOrder createRace shapeClimate shapeLand shapeLand shapeLand shapeClimate advanceRace createAvatar commandRace:city'
		),
		rows(
			'catastrophe commandCity:artifact createOrder commandCity:build commandRace:city advanceRace commandCity:build createRace advanceCity createAvatar event'
		),
		rows(
			'catastrophe createAvatar commandOrder:artifact advanceCity commandCity:build advanceRace commandCity:artifact commandCity:army commandRace:city createOrder event'
		)
	],
	tempter: [
		rows(
			'catastrophe createAvatar createRace corruptLand shapeLand corruptLand shapeClimate shapeLand createOrder corruptRace event'
		),
		rows(
			'catastrophe createAvatar corruptCity createOrder corruptRace createRace createOrder commandRace:city commandOrder:other commandCity:artifact event'
		),
		rows(
			'catastrophe createAvatar commandRace:war corruptCity corruptRace commandOrder:other createOrder commandCity:army commandAvatar:other commandOrder:artifact event'
		)
	],
	warlord: [
		rows(
			'catastrophe createAvatar createRace shapeClimate shapeLand shapeLand shapeClimate corruptLand createRace commandRace:city event'
		),
		rows(
			'catastrophe createAvatar advanceRace commandCity:army commandRace:city createRace commandRace:settle commandCity:army commandRace:war createOrder event'
		),
		rows(
			'catastrophe createOrder commandRace:alliance commandCity:army commandRace:war commandCity:army commandRace:march commandAvatar:other advanceRace createAvatar event'
		)
	],
	trickster: [
		rows(
			'catastrophe createRace corruptLand shapeLand shapeClimate shapeLand shapeClimate purifyLand event createOrder createAvatar'
		),
		rows(
			'catastrophe createSubrace corruptRace commandRace:settle shapeLand createRace createOrder commandRace:city purifyCity commandOrder:other event'
		),
		rows(
			'catastrophe createSubrace commandRace:war commandAvatar:other commandOrder:other commandCity:other corruptCity commandRace:peace createAvatar commandCity:artifact event'
		)
	]
};
/** Most deeds of an NPC god in one turn. */
export const DEEDS_MAX = 3;

/** Two dice this high bring an event. After a quiet round it takes less. */
export const EVENT_FROM = 8;
export const QUIET = 2;
/** Which event it is, by age. */
export const EVENTS: [string[], string[], string[]] = [
	['eruption', 'star', 'flood', 'drought', 'mild', 'storm', 'spring', 'winter', 'quake', 'island', 'light'],
	[
		...['plague', 'uprising', 'oblivion', 'famine', 'harvest', 'migration'],
		...['quarrel', 'discovery', 'temptation', 'newcomers', 'star']
	],
	[
		...['uprising', 'mutiny', 'plague', 'temptation', 'truce', 'quarrel'],
		...['famine', 'favour', 'rift', 'theft', 'resettled']
	]
];
/** What it takes to prevent an event. */
export const ward = (key: string): number => PREVENT[FATES[key].weight - 1];

export interface Deed {
	seat: SeatId;
	key: CostKey;
	task?: string;
	target?: Ref;
	other?: Ref;
}
export const parts = (line: Line) => line.split(':') as [CostKey, string?];

/** Everything an action could be about. */
export function targets(s: Game, key: CostKey, task?: string): (Ref & { name: string; by: SeatId[] })[] {
	return (TARGETS[key] ?? []).flatMap((t) =>
		(Object.values(s[TABLE[t]]) as any[])
			.filter((x) => !x.gone && (key === 'resurrect' ? !x.alive : x.alive !== false))
			.filter((x) => !(key === 'commandCity' && task && task !== 'other' && !x.level))
			.map((x) => ({ t, id: x.id as string, name: x.name as string, by: (x.creators ?? [x.by]) as SeatId[] }))
	);
}
/** Peoples that this one could make war, peace or an alliance with. */
export function partners(s: Game, race: string, task: string): (Ref & { name: string })[] {
	const now = s.races[race]?.relations ?? {};
	return targets(s, 'commandRace')
		.filter((x) => x.id !== race && (task === 'peace' ? now[x.id] === 'war' : now[x.id] !== task))
		.map(({ t, id, name }) => ({ t, id, name }));
}

/** What a line means in this world. Null if there is nothing it could be about. */
export function suit(s: Game, seat: SeatId, line: Line, random: () => number): Deed | null {
	const [key, task] = parts(line);
	const out: Deed = { seat, key, ...(task ? { task } : {}) };
	if (!TARGETS[key]) return out;
	const pick = <T>(list: T[]): T | undefined => list[Math.floor(random() * list.length)];
	const all = targets(s, key, task).filter(
		(x) => !['war', 'peace', 'alliance'].includes(task ?? '') || partners(s, x.id, task!).length
	);
	const own = all.filter((x) => x.by.includes(seat));
	const foreign = all.filter((x) => !x.by.includes(seat));
	// It commands what is its own, and corrupts or strikes what belongs to others.
	const harm = key.startsWith('corrupt') || key === 'catastrophe';
	const at = pick(harm ? (foreign.length ? foreign : all) : own.length ? own : LOOSE.includes(key) ? all : []);
	if (!at) return LOOSE.includes(key) ? out : null;
	out.target = { t: at.t, id: at.id };
	if (task === 'war' || task === 'peace' || task === 'alliance') {
		const to = pick(partners(s, at.id, task))!;
		out.other = { t: to.t, id: to.id };
	}
	return out;
}
/**
 * The deed for two dice. If a line is not possible or too expensive, the next one counts, and after the last one the
 * first. Null if the power is enough for nothing.
 */
export function oracle(s: Game, seat: SeatId, sum: number, random: () => number): { at: number; deed: Deed } | null {
	const lines = ROLLS[s.seats[seat].npc!.temper][s.age as 0];
	for (let i = 0; i < lines.length; i++) {
		const at = (sum - FIRST + i) % lines.length;
		if (priceOf(s, parts(lines[at])[0]) > s.seats[seat].power) continue;
		const deed = suit(s, seat, lines[at], random);
		if (deed) return { at, deed };
	}
	return null;
}
