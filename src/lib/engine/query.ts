import { has, type Trait } from './catalog.ts';
import type { Avatar, City, Game, Leaning, Ref, Seat, SeatId, Thingy } from './types.ts';

export const alive = <T extends { gone: boolean }>(r: Record<string, T>): T[] =>
	Object.values(r).filter((x) => !x.gone);

export const TABLE = {
	race: 'races',
	city: 'cities',
	order: 'orders',
	army: 'armies',
	avatar: 'avatars',
	artifact: 'artifacts'
} as const satisfies Record<Thingy, keyof Game>;

export function find(s: Game, ref: Ref): any {
	if (!Object.hasOwn(TABLE, ref?.t ?? '')) return undefined;
	const table = s[TABLE[ref.t]] as Record<string, any>;
	return Object.hasOwn(table, ref.id) ? table[ref.id] : undefined;
}

export function leaning(value: number): Leaning {
	return value <= -2 ? 'chaotic' : value >= 2 ? 'lawful' : 'neutral';
}

/** Seats that have joined and not left. */
export const members = (s: Game): Seat[] => Object.values(s.seats).filter((x) => !x.removed);
export const players = (s: Game): Seat[] => members(s).filter((x) => x.inGame);
/** Members with a person behind them. Nothing ever waits for the others or asks them. */
export const people = (s: Game): Seat[] => members(s).filter((x) => !x.npc);
export const npcs = (s: Game): Seat[] => members(s).filter((x) => x.npc);
export const activeSeat = (s: Game): SeatId | null =>
	s.phase === 'playing' && s.stage === 'turns' ? (s.order[s.active] ?? null) : null;

export const hexesOf = (s: Game, race: string): number[] => {
	const out: number[] = [];
	s.map?.owner.forEach((r, i) => r === race && out.push(i));
	return out;
};

export const trait = (s: Game, hex: number, t: Trait): boolean => has(s.map!.terrain[hex], t);

export const cityAt = (s: Game, hex: number): City | undefined => alive(s.cities).find((c) => c.hex === hex);

export const livingAvatars = (s: Game): Avatar[] => alive(s.avatars).filter((a) => a.alive);

/** Cities and orders whose alignment moves along with their people, unless it has already moved this turn. */
export const followers = (s: Game, race: string): Ref[] => {
	const free = (x: { id: string; race: string }) => x.race === race && !s.used.includes(`align:${x.id}`);
	return [
		...alive(s.cities)
			.filter((c) => c.level > 0 && free(c))
			.map((c): Ref => ({ t: 'city', id: c.id })),
		...alive(s.orders)
			.filter(free)
			.map((o): Ref => ({ t: 'order', id: o.id }))
	];
};
/** Most that the followers of a people can add to its price. */
export const FOLLOWERS_MAX = 3;

/** Own order within the race, or own avatar in its territory. */
export function raceAgent(s: Game, seat: SeatId, race: string): Ref | null {
	const order = alive(s.orders).find((o) => o.by === seat && o.race === race);
	if (order) return { t: 'order', id: order.id };
	const avatar = livingAvatars(s).find((a) => a.by === seat && s.map!.owner[a.hex] === race);
	return avatar ? { t: 'avatar', id: avatar.id } : null;
}

/** Own order within the city's race, or own avatar in the city. */
export function cityAgent(s: Game, seat: SeatId, city: City): Ref | null {
	const order = alive(s.orders).find((o) => o.by === seat && o.race === city.race);
	if (order) return { t: 'order', id: order.id };
	const avatar = livingAvatars(s).find((a) => a.by === seat && a.hex === city.hex);
	return avatar ? { t: 'avatar', id: avatar.id } : null;
}

/** Without a GM other naming styles are on by default (D-80). */
export const otherStyles = (s: Game): boolean =>
	s.settings.names.others === 'on' || (s.settings.names.others === 'auto' && !s.gm);

export function yearsPerRound(s: Game): number {
	return s.settings.ages.years[s.age];
}
