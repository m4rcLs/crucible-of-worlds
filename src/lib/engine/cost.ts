import { AREAS } from './hex.ts';
import type { CostKey } from './settings.ts';
import type { Action, CostItem, Game, SeatId } from './types.ts';
import { heir } from './legacy.ts';
import { find, followers, FOLLOWERS_MAX, leaning } from './query.ts';

const base = (s: Game, key: CostKey): CostItem => ({ key, value: s.settings.costs[key][s.age] });

export const total = (items: CostItem[]): number =>
	Math.max(
		0,
		items.reduce((n, i) => n + i.value, 0)
	);

/** Area sizes a player can pay for, with the factor on the price. */
export function areaSteps(s: Game): { size: number; factor: number }[] {
	const { area, larger, factor } = s.settings.map;
	return AREAS.filter((a) => a === area || (larger && a > area)).map((size, i) => ({ size, factor: factor ** i }));
}

function areaCost(s: Game, key: CostKey, a: Action): CostItem[] {
	const items = [base(s, key)];
	const at = areaSteps(s).find((x) => x.size === (a.size ?? s.settings.map.area));
	if (at && at.factor > 1)
		items.push({ key: 'larger', value: items[0].value * (at.factor - 1), params: { size: at.size } });
	return items;
}

/** What has to be paid to wipe something out for good. */
export function eraseCost(s: Game, t: string, thing: any): CostItem {
	const key: CostKey =
		t === 'city'
			? 'commandRace'
			: t === 'army'
				? 'commandCity'
				: t === 'order'
					? 'createOrder'
					: thing?.parent
						? 'createSubrace'
						: 'createRace';
	return { key: 'erase', value: base(s, key).value, params: { name: thing?.name ?? '' } };
}

/** Complete price of an action as a list, the same list that the tooltip shows. */
export function cost(s: Game, seat: SeatId, a: Action): CostItem[] {
	const x = s.settings.extra;
	// An avatar performs the deed: only commanding the avatar is paid (once per turn for mortal deeds).
	const agent = a.via ?? (a.do === 'commandAvatar' ? a.avatar : undefined);
	if (agent) {
		const avatar = s.avatars[agent];
		if (a.do === 'commandAvatar' && s.deeds[agent] === 'mortal') return [{ key: 'already', value: 0 }];
		const items = [base(s, 'commandAvatar')];
		if (avatar && avatar.by !== seat) items.push({ key: 'foreign', value: x.avatar });
		return items;
	}
	switch (a.do) {
		case 'shapeLand':
		case 'shapeClimate':
			return areaCost(s, a.do, a);
		case 'alignLand':
			return areaCost(s, a.dir > 0 ? 'purifyLand' : 'corruptLand', a);
		case 'catastrophe': {
			const items = areaCost(s, 'catastrophe', a);
			for (const h of Array.isArray(a.hits) ? a.hits : []) {
				if (h?.erase) items.push(eraseCost(s, h.t, find(s, h)));
			}
			return items;
		}
		case 'align': {
			const race = a.target?.t === 'race';
			const items = [base(s, a.dir > 0 ? (race ? 'purifyRace' : 'purifyCity') : race ? 'corruptRace' : 'corruptCity')];
			const n = race && a.whole && s.settings.rules.wholePeople ? followers(s, a.target.id).length : 0;
			if (n) items.push({ key: 'followers', value: Math.min(n, FOLLOWERS_MAX), params: { n } });
			return items;
		}
		case 'createRace': {
			const items = [base(s, 'createRace')];
			// Whoever has always been here needs no permission and costs less.
			if (heir(s, a)) return [...items, { key: 'heir', value: -Math.min(items[0].value, x.heir ?? 2) }];
			const state =
				a.kind === 'custom' ? (s.raceList.any ? 'ok' : 'extra') : (s.raceList.kinds[a.kind as 'human'] ?? 'no');
			if (state === 'extra' && !s.raceList.any)
				items.push({ key: 'markup', value: Math.ceil((items[0].value * x.markup) / 100) });
			return items;
		}
		case 'commandRace':
		case 'commandCity': {
			const items = [base(s, a.do)];
			if (a.task === 'reform') items.push({ key: 'reform', value: -Math.floor(items[0].value / 2) });
			return items;
		}
		case 'advance':
			return [base(s, a.target?.t === 'race' ? 'advanceRace' : 'advanceCity')];
		case 'commandOrder': {
			const items = [base(s, 'commandOrder')];
			const o = s.orders[a.order];
			if (o && o.by !== seat)
				items.push(o.religious ? { key: 'foreignFaith', value: x.religious } : { key: 'foreign', value: x.order });
			if (o && s.settings.rules.clash) {
				const [l, r] = [leaning(o.align), leaning(s.races[o.race]?.align ?? 0)];
				if (l !== r && l !== 'neutral' && r !== 'neutral') items.push({ key: 'clash', value: 1 });
			}
			return items;
		}
		case 'createAvatar': {
			const items = [base(s, 'createAvatar')];
			if (s.settings.rules.avatars && (a.tier === 'monstrous' || a.tier === 'titanic'))
				items.push({ key: a.tier, value: x[a.tier as 'monstrous'] });
			return items;
		}
		case 'commandAvatar':
		case 'createSubrace':
		case 'event':
		case 'createOrder':
		case 'resurrect':
			return [base(s, a.do)];
	}
	return [];
}

/** Under which heading the spending appears in the statistics. */
export function costKey(a: Action): CostKey {
	if (a.via) return 'commandAvatar';
	if (a.do === 'alignLand') return a.dir > 0 ? 'purifyLand' : 'corruptLand';
	if (a.do === 'align') {
		const race = a.target?.t === 'race';
		return a.dir > 0 ? (race ? 'purifyRace' : 'purifyCity') : race ? 'corruptRace' : 'corruptCity';
	}
	if (a.do === 'advance') return a.target?.t === 'race' ? 'advanceRace' : 'advanceCity';
	return a.do as CostKey;
}
