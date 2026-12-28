import { distance } from '#lib/engine/hex.ts';
import { alive, type Game, type SeatId } from '#lib/engine/index.ts';
import { members } from '#lib/engine/query.ts';
import type { LogEntry } from '#lib/shared.ts';
import { concerns } from './lore.ts';
import { creations } from './recap.ts';

/**
 * Story questions: what an entry is about, and how many questions there are. Texts: ask_<topic>_<number>.
 * Answers in old worlds point to these numbers, so a text never gets another meaning. New ones are added at the end.
 */
export const TOPICS = {
	land: 11,
	climate: 9,
	race: 10,
	city: 8,
	work: 7,
	artifact: 6,
	order: 7,
	avatar: 7,
	war: 7,
	battle: 7,
	death: 5,
	ruin: 8,
	peace: 5,
	turning: 7
} as const;
export type Topic = keyof typeof TOPICS;
const ABOUT: Record<string, Topic> = {
	...{ land: 'land', river: 'land', landmark: 'land', climate: 'climate' },
	...{ race: 'race', subrace: 'race', settle: 'race', city: 'city', grow: 'city', build: 'work', advance: 'work' },
	...{ artifact: 'artifact', order: 'order', avatar: 'avatar', avatarDeed: 'avatar', orderDeed: 'order' },
	...{ war: 'war', army: 'war', outcome: 'battle', duel: 'battle', fate: 'death', catastrophe: 'ruin' },
	...{ alliance: 'peace', peace: 'peace', align: 'turning', alignLand: 'turning' }
} as Record<string, Topic>;
/** The more there is to tell, the likelier it is asked about. */
const RANK: Topic[] = [
	...(['death', 'ruin', 'battle', 'peace', 'war', 'artifact', 'avatar'] as const),
	...(['race', 'order', 'city', 'turning', 'work', 'land', 'climate'] as const)
];

/** What the world is like where something happened. */
interface Scene {
	e: LogEntry;
	/** Somebody lives in this world, or right here. */
	folk: boolean;
	near: boolean;
	/** Peoples, cities and gods in the whole world. */
	races: number;
	cities: number;
	gods: number;
}
/** Hexes from a people at which it still notices something. */
const NEAR = 2;
function scene(s: Game, e: LogEntry): Scene {
	const m = s.map;
	const at: number[] = m ? (e.data.hexes ?? (e.data.hex === undefined ? [] : [e.data.hex])) : [];
	const homes = m ? [...m.owner.flatMap((o, h) => (o ? [h] : [])), ...alive(s.cities).map((c) => c.hex)] : [];
	return {
		e,
		folk: alive(s.races).length > 0,
		near: at.some((h) => homes.some((x) => distance(m!, h, x) <= NEAR)),
		races: alive(s.races).length,
		cities: alive(s.cities).filter((c) => c.level > 0).length,
		gods: members(s).length
	};
}
const is =
	(...types: string[]) =>
	(x: Scene) =>
		types.includes(x.e.type);
const near = (x: Scene) => x.near;
const folk = (x: Scene) => x.folk;
const harsh = (x: Scene) => !!x.e.data.climate && x.e.data.climate !== 'temperate';
/** Questions that only make sense sometimes. All others always do. */
export const ONLY: Record<string, (x: Scene) => boolean> = {
	// Who will find this place first?
	land_3: (x) => x.folk && !x.near,
	// Before there are peoples, the questions go to the gods.
	land_6: (x) => !x.folk,
	land_7: (x) => !x.folk,
	land_8: near,
	land_9: (x) => x.near && x.e.type === 'land',
	land_11: is('river'),
	climate_1: near,
	climate_3: near,
	climate_5: harsh,
	climate_7: (x) => x.near && harsh(x),
	climate_9: (x) => x.gods > 1,
	race_1: is('race', 'subrace'),
	race_3: (x) => x.races > 1,
	race_6: is('race', 'subrace'),
	race_7: is('settle'),
	race_8: is('settle'),
	race_9: (x) => x.races > 1,
	race_10: (x) => !!x.e.data.parent,
	city_2: is('city'),
	city_5: (x) => x.cities > 1,
	city_6: is('city'),
	city_7: is('grow'),
	work_6: is('build'),
	work_7: is('advance'),
	artifact_4: folk,
	artifact_5: folk,
	order_4: is('orderDeed'),
	order_6: is('order'),
	order_7: is('orderDeed'),
	avatar_3: folk,
	avatar_4: is('avatarDeed'),
	avatar_6: (x) => x.folk && x.e.type === 'avatar',
	avatar_7: is('avatarDeed'),
	war_1: is('war'),
	war_5: is('war'),
	war_6: is('army'),
	war_7: is('army'),
	battle_1: folk,
	battle_3: is('outcome'),
	battle_4: is('outcome'),
	battle_5: is('outcome'),
	battle_6: is('duel'),
	battle_7: is('duel'),
	// A wounded or spared hero has neither a grave nor an heir.
	...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`death_${n}`, (x: Scene) => x.e.data.fate === 'slay'])),
	ruin_1: near,
	ruin_2: near,
	ruin_3: folk,
	ruin_5: folk,
	turning_2: (x) => x.e.type === 'align' || x.near,
	turning_3: (x) => x.e.type === 'align' || x.near,
	turning_5: (x) => ['race', 'city', 'order'].includes(x.e.data.kind),
	turning_6: is('alignLand')
};
/** Every question about an entry that fits the world as it is now. */
export function fitting(s: Game, e: LogEntry): string[] {
	const topic = ABOUT[e.type];
	if (!topic) return [];
	const here = scene(s, e);
	return Array.from({ length: TOPICS[topic] }, (_, i) => `${topic}_${i + 1}`)
		.filter((k) => ONLY[k]?.(here) ?? true)
		.map((k) => `ask_${k}`);
}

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
	for (const { e, foreign } of list) {
		const left = fitting(s, e).filter((k) => !asked(k));
		if (left.length) return { e, foreign, key: left[Math.floor(dice() * left.length)] };
	}
	return null;
}
