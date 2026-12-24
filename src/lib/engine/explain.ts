import { cost, total } from './cost.ts';
import { activeSeat, alive, cityAgent, livingAvatars, raceAgent } from './query.ts';
import type { CostKey } from './settings.ts';
import type { Action, CostItem, Game, SeatId } from './types.ts';

export interface Option {
	key: string;
	group: 'shape' | 'peoples' | 'command' | 'advance' | 'fate';
	action: Action;
	items: CostItem[];
	price: number;
	can: boolean;
	/** Why it is not possible right now, as a message code. */
	lock: { code: string; params: Record<string, string | number> } | null;
}

const LIST: { key: string; group: Option['group']; action: Action }[] = [
	{ key: 'shapeLand', group: 'shape', action: { do: 'shapeLand' } },
	{ key: 'shapeClimate', group: 'shape', action: { do: 'shapeClimate' } },
	{ key: 'purifyLand', group: 'shape', action: { do: 'alignLand', dir: 1 } },
	{ key: 'corruptLand', group: 'shape', action: { do: 'alignLand', dir: -1 } },
	{ key: 'createRace', group: 'peoples', action: { do: 'createRace', kind: 'none' } },
	{ key: 'createSubrace', group: 'peoples', action: { do: 'createSubrace' } },
	{ key: 'createOrder', group: 'peoples', action: { do: 'createOrder' } },
	{ key: 'createAvatar', group: 'peoples', action: { do: 'createAvatar' } },
	{ key: 'resurrect', group: 'peoples', action: { do: 'resurrect' } },
	{ key: 'commandRace', group: 'command', action: { do: 'commandRace' } },
	{ key: 'commandCity', group: 'command', action: { do: 'commandCity' } },
	{ key: 'commandOrder', group: 'command', action: { do: 'commandOrder' } },
	{ key: 'commandAvatar', group: 'command', action: { do: 'commandAvatar' } },
	{ key: 'advance', group: 'advance', action: { do: 'advance', target: { t: 'city' } } },
	{ key: 'purify', group: 'advance', action: { do: 'align', dir: 1, target: { t: 'city' } } },
	{ key: 'corrupt', group: 'advance', action: { do: 'align', dir: -1, target: { t: 'city' } } },
	{ key: 'event', group: 'fate', action: { do: 'event' } },
	{ key: 'catastrophe', group: 'fate', action: { do: 'catastrophe' } }
];

/** Everything a player can do, with price and the reason if it is not possible. */
export function explain(s: Game, seat: SeatId): Option[] {
	if (s.phase !== 'playing' || !s.seats[seat]) return [];
	const mine = activeSeat(s) === seat;
	const power = s.seats[seat].power;
	const price = (k: CostKey) => s.settings.costs[k][s.age];
	const unlock = { order: price('createOrder'), avatar: price('createAvatar') };
	const races = alive(s.races);
	const cities = alive(s.cities);
	const why = (key: string): Option['lock'] => {
		switch (key) {
			case 'createSubrace':
			case 'createOrder':
			case 'commandRace':
				if (!races.length) return { code: 'lockNoRace', params: {} };
				if (key === 'commandRace' && s.settings.need.race && !races.some((r) => raceAgent(s, seat, r.id)))
					return { code: 'lockPresence', params: unlock };
				return null;
			case 'commandCity':
				if (!cities.length) return { code: 'lockNoCity', params: {} };
				if (s.settings.need.city && !cities.some((c) => cityAgent(s, seat, c)))
					return { code: 'lockPresence', params: unlock };
				return null;
			case 'commandOrder':
				return alive(s.orders).length ? null : { code: 'lockNoOrder', params: {} };
			case 'commandAvatar':
				return livingAvatars(s).length ? null : { code: 'lockNoAvatar', params: {} };
			case 'resurrect':
				return Object.values(s.avatars).some((v) => !v.alive && v.by === seat && !v.gone)
					? null
					: { code: 'lockNoDead', params: {} };
			case 'advance':
			case 'purify':
			case 'corrupt':
			case 'event':
				return races.length || livingAvatars(s).length ? null : { code: 'lockNoRace', params: {} };
		}
		return null;
	};
	return LIST.map(({ key, group, action }) => {
		const items = cost(s, seat, action);
		const n = total(items);
		const pledged =
			key === 'createRace' || key === 'createSubrace'
				? Object.values(s.seats).reduce(
						(t, p) => t + (p.pledge?.to === seat && !p.removed ? Math.min(p.pledge.amount, p.power) : 0),
						0
					)
				: 0;
		let lock = why(key);
		if (!lock && power + pledged < n) lock = { code: 'lockPower', params: { need: n, have: power } };
		if (!lock && !mine) lock = { code: s.stage === 'battles' ? 'lockBattles' : 'lockTurn', params: {} };
		return { key, group, action, items, price: n, can: !lock, lock };
	});
}

/** Ideas for the current turn, best first. */
export function ideas(s: Game, seat: SeatId): string[] {
	const can = new Set(
		explain(s, seat)
			.filter((o) => o.can)
			.map((o) => o.key)
	);
	const out: string[] = [];
	const add = (key: string, when = true) => when && can.has(key) && !out.includes(key) && out.push(key);
	const under = Object.values(s.pending).some((p) => p.attack && p.seat !== seat);
	add('commandCity', under);
	add('createRace', s.age === 1 || !alive(s.races).length);
	add(
		'commandAvatar',
		livingAvatars(s).some((a) => a.by === seat)
	);
	add('shapeLand', s.age === 0);
	add('commandRace', s.age > 0);
	add('commandCity');
	add('createOrder', s.age === 2);
	add('shapeClimate', s.age === 0);
	add('createAvatar', s.age > 0);
	add('createSubrace', s.age === 1);
	add('advance', s.age > 0);
	add('shapeLand');
	return out.slice(0, 4);
}
