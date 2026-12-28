import { neighbours } from './hex.ts';
import { has, type Climate, type Terrain } from './catalog.ts';
import { find, players } from './query.ts';
import type { Tx } from './tx.ts';
import type { Action, Game, Hidden, Ref, SeatId } from './types.ts';

/** God personas (docs/table-rules.md). Ten gods per age; their texts are in the message files: god_<age>_<number>. */

const GREEN: Terrain[] = ['grass', 'forest', 'jungle', 'enchanted', 'woodhills'];
const HEIGHTS: Terrain[] = ['hills', 'woodhills', 'mountains', 'peaks', 'canyon'];
const WOODS: Terrain[] = ['forest', 'jungle', 'enchanted', 'woodhills'];
const HOT: Climate[] = ['heat', 'drought'];
const COLD: Climate[] = ['frost', 'snow'];
const HIDDEN_LAND: Terrain[] = ['chasm', 'mushroom'];
const HIDDEN_PLACE = ['cave', 'ruin', 'gate'];

type Look = { terrain: Terrain[]; climate: Climate[] };
/** Green next to barren land, or hot next to cold. */
export function contrast(m: Look, a: number, b: number): boolean {
	const one = (x: number, y: number) =>
		(GREEN.includes(m.terrain[x]) && has(m.terrain[y], 'barren')) ||
		(HOT.includes(m.climate[x]) && COLD.includes(m.climate[y]));
	return one(a, b) || one(b, a);
}
export const hiddenPlace = (type: string, d: Record<string, any>): boolean =>
	(type === 'land' && HIDDEN_LAND.includes(d.terrain)) || (type === 'landmark' && HIDDEN_PLACE.includes(d.kind));

/** What a god looks at: the event, the world before and after it, and the action it came from. */
export interface Seen {
	type: string;
	d: Record<string, any>;
	before: Game;
	s: Game;
	action: { seat: SeatId; a: Action } | null;
}
const changed = (x: Seen) =>
	((x.d.hexes ?? []) as number[]).filter(
		(h) => x.before.map!.terrain[h] !== x.s.map!.terrain[h] || x.before.map!.climate[h] !== x.s.map!.climate[h]
	);
const becomes = (x: Seen, list: readonly Terrain[]) =>
	(x.type === 'land' || x.type === 'catastrophe') &&
	changed(x).some((h) => list.includes(x.s.map!.terrain[h]) && x.before.map!.terrain[h] !== x.s.map!.terrain[h]);
const turns = (x: Seen, dir: number) =>
	['alignLand', 'align', 'eventAlign'].includes(x.type) && Math.sign(x.d.dir) === dir;
const builds = (x: Seen, ...kinds: string[]) => x.type === 'build' && kinds.includes(x.d.building);
const isEvent = (type: string, d: Record<string, any>) =>
	['event', 'eventAlign', 'eventMark', 'eventSize'].includes(type) || (type === 'artifact' && !!d.event);
const gains = (x: Seen, ...subjects: string[]) =>
	['raceDeed', 'cityDeed', 'event'].includes(x.type) && subjects.includes(x.d.subject);
const hit = (x: Seen, how: string) => x.type === 'catastrophe' && (x.d.hits ?? []).some((h: any) => h.how === how);
export { isEvent };

/** Creators of anything a story can refer to. */
export function creators(s: Game, ref: { t: string; id: string }): (SeatId | null)[] {
	if (ref.t === 'place') return [s.map?.places[ref.id]?.by ?? null];
	const x = find(s, ref as Ref);
	return x ? (x.creators ?? [x.by]) : [];
}
export const sentences = (text: string): number => (text.match(/[^.!?…]*[\p{L}\p{N}][^.!?…]*[.!?…]+/gu) ?? []).length;

interface God {
	marks: number;
	fed(x: Seen): boolean;
}
export const GODS: God[][] = [
	[
		{ marks: 1, fed: (x) => becomes(x, HEIGHTS) || (x.type === 'landmark' && x.d.kind === 'cave') },
		{
			marks: 1,
			fed: (x) =>
				x.type === 'river' ||
				becomes(x, ['sea', 'coast', 'lake', 'reef']) ||
				(x.type === 'landmark' && x.d.kind === 'waterfall')
		},
		{
			marks: 1,
			fed: (x) =>
				(x.type === 'climate' || x.type === 'catastrophe') &&
				((x.d.hexes ?? []) as number[]).some(
					(h) =>
						x.before.map!.climate[h] !== x.s.map!.climate[h] &&
						['rain', 'fog', 'frost', 'snow', 'storm'].includes(x.s.map!.climate[h])
				)
		},
		{ marks: 3, fed: (x) => x.type === 'catastrophe' || becomes(x, ['volcano', 'ash']) },
		{ marks: 1, fed: (x) => becomes(x, WOODS) },
		{
			marks: 2,
			fed: (x) =>
				turns(x, -1) ||
				((x.type === 'land' || x.type === 'catastrophe') &&
					changed(x).some((h) => {
						const [a, b] = [x.before.map!.terrain[h], x.s.map!.terrain[h]];
						return (has(b, 'barren') && !has(a, 'barren')) || (has(b, 'water') && !has(a, 'water'));
					}))
		},
		{
			marks: 1,
			fed: (x) =>
				['land', 'climate', 'catastrophe'].includes(x.type) &&
				changed(x).some((h) =>
					neighbours(x.s.map!, h).some((n) => contrast(x.s.map!, h, n) && !contrast(x.before.map!, h, n))
				)
		},
		{ marks: 2, fed: (x) => hiddenPlace(x.type, x.d) || becomes(x, HIDDEN_LAND) },
		{
			marks: 1,
			fed: (x) =>
				['land', 'climate', 'catastrophe'].includes(x.type) &&
				changed(x).some((h) => x.before.map!.shaped[h] && !x.s.gods!.hexes.includes(h))
		},
		{
			marks: 1,
			fed: (x) =>
				(['landmark', 'race', 'subrace', 'city', 'order', 'avatar', 'army', 'artifact'].includes(x.type) &&
					!!x.d.name) ||
				(x.type === 'river' && !x.d.longer && !!x.d.name) ||
				(x.type === 'named' &&
					x.d.first === true &&
					[...x.s.gods!.hexes, ...x.s.gods!.made].some((h) => (x.d.hexes ?? [x.d.hex]).includes(h)))
		}
	],
	[
		{ marks: 1, fed: (x) => x.type === 'race' || x.type === 'subrace' },
		{
			marks: 2,
			fed: (x) => (x.type === 'advance' && x.d.field === 'craft') || builds(x, 'forge', 'harbour', 'market')
		},
		{ marks: 2, fed: (x) => gains(x, 'art', 'custom', 'festival') || builds(x, 'wonder') },
		{ marks: 2, fed: (x) => turns(x, -1) },
		{ marks: 2, fed: (x) => turns(x, 1) },
		{ marks: 1, fed: (x) => ['city', 'alliance', 'peace'].includes(x.type) },
		{ marks: 2, fed: (x) => x.type === 'order' || builds(x, 'temple') },
		{
			marks: 2,
			fed: (x) =>
				(x.type === 'advance' && x.d.field === 'lore') ||
				builds(x, 'school', 'academy', 'tower') ||
				x.type === 'artifact'
		},
		{
			marks: 2,
			fed: (x) => isEvent(x.type, x.d) || ['catastrophe', 'battle', 'duel', 'fail'].includes(x.type)
		},
		{ marks: 1, fed: (x) => !!x.d.refers && sentences(x.d.story ?? '') >= 2 }
	],
	[
		{ marks: 1, fed: (x) => ['war', 'battle', 'duel'].includes(x.type) },
		{
			marks: 2,
			fed: (x) => (x.type === 'advance' && x.d.field === 'craft') || builds(x, 'forge', 'harbour', 'market', 'wall')
		},
		{
			marks: 3,
			fed: (x) => x.type === 'catastrophe' || (x.type === 'outcome' && ['ruin', 'occupy'].includes(x.d.fate))
		},
		{
			marks: 2,
			fed: (x) =>
				(x.type === 'fate' && x.d.fate === 'slay') ||
				(x.type === 'outcome' && (x.d.fate === 'erase' || !!x.d.destroyed?.length)) ||
				hit(x, 'slain') ||
				hit(x, 'erase')
		},
		{ marks: 2, fed: (x) => x.type === 'alliance' || x.type === 'peace' || gains(x, 'realm') },
		{
			marks: 2,
			fed(x) {
				if (x.type === 'war' && x.d.before === 'alliance') return true;
				if (x.type === 'battle') {
					const b = x.s.battles[x.d.battle];
					const races = (list: string[]) => list.map((i) => x.s.armies[i]?.race);
					return !!b && races(b.a).some((r) => r && races(b.d).includes(r));
				}
				const at = x.action;
				if (!at || (x.type === 'declare' && !at.a.attack)) return false;
				const thing =
					at.a.do === 'commandOrder'
						? x.s.orders[at.a.order]
						: at.a.do === 'commandAvatar'
							? x.s.avatars[at.a.avatar]
							: undefined;
				return !!thing && thing.by !== at.seat && !['level', 'duel', 'voteOpen'].includes(x.type);
			}
		},
		{ marks: 1, fed: (x) => ['avatar', 'duel', 'level'].includes(x.type) },
		{ marks: 1, fed: (x) => x.type === 'prophecy' || x.type === 'prophecyTrue' },
		{ marks: 2, fed: (x) => x.type === 'artifact' || builds(x, 'wonder') },
		{
			marks: 2,
			fed: (x) =>
				['align', 'eventAlign', 'alignFree'].includes(x.type) && ['race', 'city', 'order'].includes(x.d.ref?.t)
		}
	]
];

/** Marks turn into power, or after the last age into sentences of the epilogue. */
export const SCALE = [
	[13, 10],
	[9, 8],
	[6, 6],
	[3, 4],
	[1, 2]
] as const;
export const reward = (marks: number, n: number): number => {
	const m = n > 5 ? Math.ceil(marks / 2) : marks;
	const [top] = SCALE;
	// Beyond the scale, every five further marks are worth one more.
	if (m >= top[0]) return top[1] + Math.floor((m - top[0]) / 5);
	return SCALE.find(([from]) => m >= from)?.[1] ?? 0;
};
export const share = (marks: number, n: number): number => {
	const m = n > 5 ? Math.ceil(marks / 2) : marks;
	return m >= 13 ? 3 : m >= 6 ? 2 : 1;
};

/** Counts openly for all ten gods, whoever acted, so that nobody can tell who is in play. */
export function feed(tx: Tx, type: string, d: Record<string, any>, before: Game) {
	const g = tx.s.gods;
	if (!g || !tx.s.settings.rules.gods || g.age !== tx.s.age || !tx.s.map) return;
	const seen: Seen = { type, d, before, s: tx.s, action: tx.action };
	const most = g.n <= 3 ? 2 : 1;
	const fed = GODS[g.age].flatMap((god, i) => (g.turn[i] < most && god.fed(seen) ? [i] : []));
	if (fed.length) {
		tx.set(
			'gods.marks',
			g.marks.map((m, i) => (fed.includes(i) ? m + GODS[g.age][i].marks : m))
		);
		tx.set(
			'gods.turn',
			g.turn.map((m, i) => (fed.includes(i) ? m + 1 : m))
		);
		d.fed = fed;
	}
	if (['land', 'climate', 'catastrophe'].includes(type))
		tx.set('gods.hexes', [...new Set([...g.hexes, ...changed(seen)])]);
	if (type === 'river') {
		const r = Object.values(tx.s.map.rivers).find((x) => x.hexes.includes(d.hex) && !d.longer);
		if (r) tx.set('gods.made', [...g.made, ...r.hexes]);
	}
}

/** Draws at the start of an age. The public part only says which place in the pack somebody drew, never which god. */
export function dealGods(tx: Tx) {
	const s = tx.s;
	if (!s.settings.rules.gods) {
		if (s.gods) tx.set('gods', null);
		return;
	}
	const all = players(s).map((p) => p.id);
	if (s.gods?.age === s.age) {
		// Late joiners draw from what nobody plays, as long as there is something left.
		for (const id of all) {
			if (s.gods.cards[id]) continue;
			const rest = Object.values(tx.s.gods!.cards).filter((c) => 'rest' in c).length;
			tx.set(`gods.cards.${id}`, { rest });
		}
		return;
	}
	const two = all.length <= 5;
	const deal = s.deals + 1;
	tx.set('deals', deal);
	tx.set('gods', {
		deal,
		age: s.age,
		round: s.round,
		n: all.length,
		cards: Object.fromEntries(all.map((id, i) => [id, { at: two ? [2 * i, 2 * i + 1] : [i] }])),
		marks: Array(10).fill(0),
		turn: Array(10).fill(0),
		hexes: [],
		made: []
	});
	tx.log('deal', { two }, { seat: null });
}

/** Can still choose between two gods? After the first round the first card counts as kept. */
export const choosing = (s: Game, seat: SeatId): boolean => {
	const c = s.gods?.cards[seat];
	return (
		!!c &&
		'at' in c &&
		c.at.length === 2 &&
		s.gods!.round === s.round &&
		s.phase === 'playing' &&
		!s.chosen[`${s.gods!.deal}:${seat}`]
	);
};

/** The gods a player has drawn. Only possible where the hidden order is known: on the server. */
export function drawn(s: Game, seat: SeatId, hidden: Hidden): number[] {
	const g = s.gods;
	const c = g?.cards[seat];
	if (!g || !c) return [];
	const pack = hidden.order(`gods:${g.deal}`, 10);
	if ('at' in c) return c.at.map((i) => pack[i]);
	const taken = Object.entries(g.cards).flatMap(([id, x]) => ('at' in x ? [godOf(s, id, hidden)] : []));
	return hidden
		.order(`rest:${g.deal}`, 10)
		.filter((i) => !taken.includes(i))
		.slice(c.rest, c.rest + 1);
}
export function godOf(s: Game, seat: SeatId, hidden: Hidden): number | null {
	const list = drawn(s, seat, hidden);
	return (list.length > 1 ? list[hidden.kept(s.gods!.deal, seat) ?? 0] : list[0]) ?? null;
}

type Shown = { seat: SeatId; god: number; marks: number; say?: number; power?: number };
/** The end of an age: every god is shown, and the marks turn into power or into words. */
export function reveal(tx: Tx) {
	const s = tx.s;
	const g = s.gods;
	if (!g || !s.settings.rules.gods || g.age !== s.age) return;
	const last = s.age >= 2;
	const list = players(s).flatMap((p): Shown[] => {
		const god = godOf(s, p.id, tx.hidden);
		if (god === null) return [];
		const marks = g.marks[god];
		return [{ seat: p.id, god, marks, ...(last ? { say: share(marks, g.n) } : { power: reward(marks, g.n) }) }];
	});
	for (const x of list) if (x.power) tx.set(`seats.${x.seat}.power`, s.seats[x.seat].power + x.power);
	tx.set('gods', null);
	if (last && list.length) {
		// Fewest marks first. If tied, whoever sat down later begins.
		const place = Object.keys(s.seats);
		const order = [...list].sort((a, b) => a.marks - b.marks || place.indexOf(b.seat) - place.indexOf(a.seat));
		tx.set('epilogue', { at: 0, list: order.map(({ seat, god, say }) => ({ seat, god, say: say! })) });
	}
	tx.log('gods', { list, marks: g.marks }, { seat: null });
}

/** Who may add to the epilogue now. */
export function teller(s: Game) {
	const e = s.phase === 'finished' ? s.epilogue : null;
	return e?.list[e.at] ?? null;
}
/** Someone who has left does not hold up the epilogue. */
export function nextTeller(tx: Tx) {
	let at = tx.s.epilogue!.at + 1;
	while (at < tx.s.epilogue!.list.length && tx.s.seats[tx.s.epilogue!.list[at].seat]?.removed) at++;
	tx.set('epilogue.at', at);
}
