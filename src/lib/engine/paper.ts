import * as C from './catalog.ts';
import { moveArtifact, nameOf, text } from './actions.ts';
import { PREVENT } from './director.ts';
import { fateKeys, FATES } from './fates.ts';
import { reward, share } from './gods.ts';
import { drawGoal, goalCards, layGoals, VALUE } from './goals.ts';
import { activeSeat, find, members, players, TABLE } from './query.ts';
import { joinWaiting, orderBy } from './rounds.ts';
import { costKeys, type CostKey } from './settings.ts';
import { need, type Tx } from './tx.ts';
import type { Command, Entry, Game, Paper, Ref, Seat, SeatId, Thingy } from './types.ts';

/*
 * A companion world: the group plays on paper, and the app keeps dice, power and the chronicle.
 * There is no map, so nothing here asks for a hex. The app reminds, but the group decides: nothing is refused
 * because of a rule, and everything can be corrected later.
 */

export const freshPaper = (): Paper => ({ marks: Array(10).fill(0), fate: false });
/** Between two rounds: the dice are next. */
export const resting = (s: Game): boolean => !!s.paper && s.phase === 'playing' && !s.order.length;
/** What an action costs in this age. */
export const priceOf = (s: Game, key: CostKey): number => s.settings.costs[key][s.age];

/** What can be done with each power. The first one is meant if nothing else is said. */
export const TASKS: Partial<Record<CostKey, readonly string[]>> = {
	commandRace: ['city', 'settle', 'march', 'war', 'alliance', 'peace', 'other'],
	commandCity: ['build', 'army', 'artifact', 'other'],
	commandOrder: ['other', 'artifact'],
	commandAvatar: ['other', 'artifact']
};
/** Whom an action can be about. */
export const TARGETS: Partial<Record<CostKey, readonly Thingy[]>> = {
	createSubrace: ['race'],
	commandRace: ['race'],
	commandCity: ['city'],
	advanceRace: ['race'],
	advanceCity: ['city'],
	purifyRace: ['race'],
	corruptRace: ['race'],
	purifyCity: ['city', 'order', 'avatar', 'army'],
	corruptCity: ['city', 'order', 'avatar', 'army'],
	event: ['race', 'city', 'avatar', 'order', 'army', 'artifact'],
	createOrder: ['race'],
	commandOrder: ['order'],
	createAvatar: ['race'],
	commandAvatar: ['avatar'],
	resurrect: ['avatar'],
	catastrophe: ['race', 'city', 'avatar', 'order', 'army']
};
/** Where the target may be left out. */
export const LOOSE: readonly CostKey[] = ['event', 'catastrophe', 'createAvatar'];
/** Whether something needs a name of its own. */
export const named = (key: CostKey, task?: string): boolean =>
	['createRace', 'createSubrace', 'createOrder', 'createAvatar', 'advanceRace', 'advanceCity'].includes(key) ||
	(key === 'commandRace' && task === 'city') ||
	(key === 'commandCity' && task === 'army') ||
	task === 'artifact';

const own = (key: unknown): key is CostKey => costKeys.includes(key as CostKey);
const amount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 999;

function charge(tx: Tx, seat: SeatId, key: string, n: number) {
	const p = tx.s.seats[seat];
	if (!p || !n) return;
	tx.set(`seats.${seat}.power`, p.power - n);
	if (own(key)) tx.set(`seats.${seat}.spent.${key}`, Math.max(0, (p.spent[key] ?? 0) + n));
}
/** Something that still exists, of one of these kinds. */
function about(s: Game, v: any, kinds: readonly Thingy[], dead = false): { ref: Ref; x: any } {
	need(v && kinds.includes(v.t), 'missing');
	const x = find(s, v);
	need(x && !x.gone && (dead || x.alive !== false), 'missing');
	return { ref: { t: v.t, id: v.id }, x };
}
const player = (s: Game, id: unknown): Seat => {
	const p = typeof id === 'string' && Object.hasOwn(s.seats, id) ? s.seats[id] : undefined;
	need(p && !p.removed, 'missing');
	return p;
};

type Told = [type: string, data: Record<string, any>];
interface Note {
	tx: Tx;
	c: Command;
	by: SeatId;
	where: string;
}
/** Adds a new thing and says what the chronicle needs to know of it. */
function add(n: Note, t: Thingy, prefix: string, rest: Record<string, any>): Ref {
	const id = n.tx.id(prefix);
	n.tx.set(`${TABLE[t]}.${id}`, {
		id,
		name: nameOf(n.c.name),
		desc: '',
		gone: false,
		since: n.tx.s.round,
		...(n.where ? { where: n.where } : {}),
		...rest
	});
	return { t, id };
}

function people(n: Note, parent: string | null): Ref {
	const { tx, c, by } = n;
	const from = parent ? tx.s.races[parent] : null;
	const known = C.kinds.includes(c.kind);
	const ref = add(n, 'race', 'r', {
		kind: from ? from.kind : known ? c.kind : 'custom',
		custom: from ? from.custom : known ? '' : text(c.kind, 40),
		style: 'world',
		parent,
		creators: [by],
		align: from?.align ?? 0,
		home: -1,
		advances: [],
		relations: {}
	});
	// A new people comes with an order that worships its creator, as in every other world.
	const o = tx.id('o');
	const { name } = tx.s.races[ref.id];
	tx.set(`orders.${o}`, {
		id: o,
		name: `${name} ${tx.s.lang === 'de' ? '– Kult von' : '– Cult of'} ${tx.s.seats[by].name}`,
		desc: '',
		gone: false,
		since: tx.s.round,
		race: ref.id,
		by,
		kind: 'sect',
		religious: true,
		hex: -1,
		align: tx.s.races[ref.id].align
	});
	return ref;
}
function artifact(n: Note, holder: { ref: Ref; x: any }): Told {
	const { tx, c, by } = n;
	const ref = add(n, 'artifact', 'x', {
		kind: (C.artifactKinds as readonly string[]).includes(c.kind) ? c.kind : 'other',
		by,
		bonus: 1,
		when: { on: 'always' },
		place: holder.ref,
		equipped: false,
		history: [{ round: tx.s.round, text: 'made', who: holder.x.name }]
	});
	return ['artifact', { name: nameOf(c.name), of: holder.x.name, ref }];
}
function advance(n: Note, t: 'race' | 'city'): Told {
	const { ref, x } = about(n.tx.s, n.c.target, [t]);
	const name = nameOf(n.c.name);
	n.tx.set(`${TABLE[t]}.${x.id}.advances`, [...x.advances, { name, military: false, sea: false, terrain: null }]);
	return ['advance', { name, who: x.name, ref }];
}
function lean(n: Note, kinds: readonly Thingy[], dir: 1 | -1): Told {
	const { ref, x } = about(n.tx.s, n.c.target, kinds);
	n.tx.set(`${TABLE[ref.t]}.${x.id}.align`, x.align + dir);
	return ['align', { name: x.name, dir, value: x.align + dir, ref }];
}
/** Sets or ends what connects two peoples, on both sides. */
function relate(tx: Tx, a: string, b: string, how: string | undefined) {
	for (const [x, y] of [
		[a, b],
		[b, a]
	]) {
		if (how) tx.set(`races.${x}.relations.${y}`, how);
		else tx.remove(`races.${x}.relations.${y}`);
	}
}

const deeds: Record<CostKey, (n: Note) => Told> = {
	shapeLand: ({ c }) => [
		'land',
		{ name: text(c.name, 60), ...(C.terrains.includes(c.kind) ? { terrain: c.kind } : {}) }
	],
	shapeClimate: ({ c }) => ['climate', C.climates.includes(c.kind) ? { climate: c.kind } : {}],
	purifyLand: () => ['alignLand', { dir: 1 }],
	corruptLand: () => ['alignLand', { dir: -1 }],
	createRace(n) {
		const ref = people(n, null);
		const { name, kind, custom } = n.tx.s.races[ref.id];
		return ['race', { name, kind, custom, ref }];
	},
	createSubrace(n) {
		const { x } = about(n.tx.s, n.c.target, ['race']);
		const ref = people(n, x.id);
		return ['subrace', { name: n.tx.s.races[ref.id].name, parent: x.name, ref }];
	},
	commandRace(n) {
		const { tx, c, by } = n;
		const { ref, x } = about(tx.s, c.target, ['race']);
		switch (c.task) {
			case 'city': {
				const made = add(n, 'city', 'c', {
					hex: -1,
					race: x.id,
					by,
					align: x.align,
					level: 1,
					calmSince: tx.s.round,
					grownBy: 0,
					buildings: [],
					advances: []
				});
				return ['city', { name: tx.s.cities[made.id].name, race: x.name, ref: made }];
			}
			case 'settle':
				return ['settle', { name: x.name, ref }];
			case 'march':
				return ['march', { name: x.name, ref }];
			case 'war':
			case 'alliance':
			case 'peace': {
				const y = about(tx.s, c.other, ['race']).x;
				need(y.id !== x.id, 'missing');
				const old = x.relations[y.id];
				relate(tx, x.id, y.id, c.task === 'peace' ? undefined : c.task);
				return [c.task, { name: x.name, other: y.name, ref, with: y.id, ...(old ? { old } : {}) }];
			}
		}
		return ['raceDeed', { name: x.name, ref }];
	},
	commandCity(n) {
		const { tx, c, by } = n;
		const { ref, x } = about(tx.s, c.target, ['city']);
		switch (c.task) {
			case 'build': {
				const building = C.buildings.includes(c.kind) ? c.kind : 'other';
				const name = text(c.name, 60);
				need(name || building !== 'other', 'name');
				tx.set(`cities.${x.id}.buildings`, [...x.buildings, { kind: building, name }]);
				return ['build', { city: x.name, building, name, ref }];
			}
			case 'army': {
				const made = add(n, 'army', 'm', {
					race: x.race,
					home: x.id,
					by,
					hex: -1,
					align: tx.s.races[x.race]?.align ?? 0,
					state: 'ready',
					leader: null
				});
				return ['army', { name: tx.s.armies[made.id].name, city: x.name, ref: made }];
			}
			case 'artifact':
				return artifact(n, { ref, x });
		}
		return ['cityDeed', { name: x.name, ref }];
	},
	advanceRace: (n) => advance(n, 'race'),
	advanceCity: (n) => advance(n, 'city'),
	purifyRace: (n) => lean(n, TARGETS.purifyRace!, 1),
	corruptRace: (n) => lean(n, TARGETS.corruptRace!, -1),
	purifyCity: (n) => lean(n, TARGETS.purifyCity!, 1),
	corruptCity: (n) => lean(n, TARGETS.corruptCity!, -1),
	event({ tx, c }) {
		const at = c.target ? about(tx.s, c.target, TARGETS.event!) : null;
		return ['event', { title: text(c.name, 60), ...(at ? { name: at.x.name, ref: at.ref } : {}) }];
	},
	catastrophe({ tx, c }) {
		const at = c.target ? about(tx.s, c.target, TARGETS.catastrophe!) : null;
		return ['catastrophe', { name: text(c.name, 60), ...(at ? { other: at.x.name, ref: at.ref } : {}) }];
	},
	createOrder(n) {
		const { tx, c, by } = n;
		const { x } = about(tx.s, c.target, ['race']);
		const kind = (C.orderKinds as readonly string[]).includes(c.kind) ? c.kind : 'other';
		const ref = add(n, 'order', 'o', { race: x.id, by, kind, religious: kind === 'sect', hex: -1, align: x.align });
		return ['order', { name: tx.s.orders[ref.id].name, race: x.name, kind, ref }];
	},
	commandOrder(n) {
		const at = about(n.tx.s, n.c.target, ['order']);
		return n.c.task === 'artifact' ? artifact(n, at) : ['orderDeed', { name: at.x.name, ref: at.ref }];
	},
	createAvatar(n) {
		const { tx, c, by } = n;
		const at = c.target ? about(tx.s, c.target, ['race']) : null;
		const epithet = text(c.epithet, 80);
		const ref = add(n, 'avatar', 'v', {
			epithet,
			by,
			hex: -1,
			race: at?.x.id ?? null,
			order: null,
			form: C.forms.includes(c.kind) ? c.kind : '',
			calling: '',
			tier: 'heroic',
			level: 1,
			levelled: 0,
			align: 0,
			strengths: [],
			weaknesses: [],
			marks: [],
			alive: true,
			madeRace: false
		});
		return ['avatar', { name: tx.s.avatars[ref.id].name, epithet, ref }];
	},
	commandAvatar(n) {
		const at = about(n.tx.s, n.c.target, ['avatar']);
		return n.c.task === 'artifact' ? artifact(n, at) : ['avatarDeed', { name: at.x.name, ref: at.ref }];
	},
	resurrect({ tx, c }) {
		const { ref, x } = about(tx.s, c.target, ['avatar'], true);
		need(!x.alive, 'missing');
		tx.set(`avatars.${x.id}.alive`, true);
		return ['resurrect', { name: x.name, ref }];
	}
};

/** What becomes of something: a ruin, a death, the end, or a new master. */
function lose(tx: Tx, ref: Ref, x: any, how: string, to?: unknown): Record<string, any> {
	const path = `${TABLE[ref.t]}.${x.id}`;
	const said = { name: x.name, how, ref };
	if (how === 'ruin' && ref.t === 'city') {
		tx.set(`${path}.level`, 0);
		return { ...said, was: x.level };
	}
	if (how === 'dead' && ref.t === 'avatar') {
		tx.set(`${path}.alive`, false);
		return said;
	}
	if (how === 'taken' && ref.t === 'city') {
		const y = about(tx.s, to, ['race']).x;
		need(y.id !== x.race, 'missing');
		tx.set(`${path}.race`, y.id);
		return { ...said, other: y.name, was: x.race };
	}
	need(how === 'gone', 'bad');
	tx.set(`${path}.gone`, true);
	return said;
}
/** How something usually ends. */
const END: Record<Thingy, string> = {
	...{ city: 'ruin', avatar: 'dead' },
	...{ race: 'gone', order: 'gone', army: 'gone', artifact: 'gone' }
};
/** Things that can meet in battle. */
export const FIGHTERS: readonly Thingy[] = ['army', 'avatar', 'city', 'race', 'order'];

/** Things that happen without anyone paying for them. */
const free: Record<string, (tx: Tx, c: Command) => Told> = {
	battle(tx, c) {
		const [a, d] = [about(tx.s, c.a, FIGHTERS), about(tx.s, c.d, FIGHTERS)];
		need(a.x.id !== d.x.id || a.ref.t !== d.ref.t, 'missing');
		const won = c.won === 'a' ? a : c.won === 'd' ? d : null;
		const loser = won === a ? d : a;
		const lost = won && c.fall === true ? lose(tx, loser.ref, loser.x, END[loser.ref.t]) : null;
		return ['battle', { a: a.x.name, d: d.x.name, ...(won ? { won: won.x.name } : {}), ...(lost ? { lost } : {}) }];
	},
	end(tx, c) {
		const { ref, x } = about(tx.s, c.target, Object.keys(TABLE) as Thingy[]);
		return ['lost', lose(tx, ref, x, String(c.how), c.other)];
	},
	hand(tx, c) {
		const { ref, x } = about(tx.s, c.target, ['artifact']);
		const to = about(tx.s, c.other, ['avatar', 'city', 'order']);
		moveArtifact(tx, x.id, to.ref, 'taken', to.x.name);
		return ['take', { name: to.x.name, artifact: x.name, ref, was: x.place }];
	},
	note(tx, c) {
		const said = text(c.name, 300);
		need(said, 'text');
		return ['told', { text: said }];
	},
	/** An event from the table of the Director. Whoever prevents it pays. */
	chance(tx, c) {
		need(fateKeys.includes(c.key), 'bad');
		const { mood, weight } = FATES[c.key];
		if (!c.by) return ['chance', { event: c.key, mood }];
		const by = player(tx.s, c.by);
		const paid = PREVENT[weight - 1];
		charge(tx, by.id, '', paid);
		return ['chanceStopped', { event: c.key, mood, paid }];
	}
};

/** Entries of the chronicle that can be corrected, and which of them have made something. */
const MAKES = ['race', 'subrace', 'city', 'order', 'army', 'avatar', 'artifact'];
const OPEN = [
	...MAKES,
	...[
		'land',
		'climate',
		'alignLand',
		'align',
		'settle',
		'march',
		'war',
		'alliance',
		'peace',
		'raceDeed',
		'build',
		'cityDeed'
	],
	...['advance', 'event', 'catastrophe', 'orderDeed', 'avatarDeed', 'resurrect'],
	...['battle', 'lost', 'take', 'told', 'chance', 'chanceStopped']
];
export const fixable = (s: Game, e: Pick<Entry, 'type' | 'data'>): boolean => !!s.paper && OPEN.includes(e.type);
export const makes = (type: string): boolean => MAKES.includes(type);
/** Entries with a name of their own that can be changed. */
export const renames = (e: Pick<Entry, 'type' | 'data'>): boolean =>
	makes(e.type) || ['land', 'advance', 'catastrophe'].includes(e.type) || (e.type === 'build' && !!e.data.name);

const refer = (s: Game, ref: Ref): boolean => {
	const all = (t: Record<string, any>, ok: (x: any) => boolean) => Object.values(t).some(ok);
	const by = (k: string) => (x: any) => !x.gone && x[k] === ref.id;
	if (ref.t === 'race') {
		const { parent, relations } = { parent: by('parent'), relations: s.races[ref.id]?.relations ?? {} };
		// Its first order came with it and goes with it.
		const orders = Object.values(s.orders).filter(by('race')).length;
		return (
			all(s.races, parent) ||
			all(s.cities, by('race')) ||
			all(s.avatars, by('race')) ||
			all(s.armies, by('race')) ||
			orders > 1 ||
			Object.keys(relations).length > 0
		);
	}
	const held = all(s.artifacts, (x) => !x.gone && x.place.t === ref.t && x.place.id === ref.id);
	return held || (ref.t === 'city' && all(s.armies, by('home')));
};
/** Takes back what an entry has changed in the world. Its price is somebody else's business. */
function revert(tx: Tx, e: Entry) {
	const s = tx.s;
	const { ref, name } = e.data as { ref?: Ref; name: string };
	const x = ref && find(s, ref);
	const path = ref && `${TABLE[ref.t]}.${ref.id}`;
	if (makes(e.type)) {
		if (!x) return;
		need(!refer(s, ref!), 'paperUsed', { name: x.name });
		if (ref!.t === 'race') for (const o of Object.values(s.orders)) if (o.race === ref!.id) tx.remove(`orders.${o.id}`);
		return tx.remove(path!);
	}
	const without = (list: any[], ok: (y: any) => boolean) => {
		const i = list.findLastIndex(ok);
		return i < 0 ? list : list.filter((_, n) => n !== i);
	};
	const rise = (lost: any) => {
		const y = find(s, lost.ref);
		const at = `${TABLE[lost.ref.t as Thingy]}.${lost.ref.id}`;
		if (!y) return;
		if (lost.how === 'ruin') tx.set(`${at}.level`, lost.was || 1);
		else if (lost.how === 'dead') tx.set(`${at}.alive`, true);
		else if (lost.how === 'taken') tx.set(`${at}.race`, lost.was);
		else tx.set(`${at}.gone`, false);
	};
	switch (e.type) {
		case 'align':
			if (x) tx.set(`${path}.align`, x.align - e.data.dir);
			return;
		case 'advance':
			if (x)
				tx.set(
					`${path}.advances`,
					without(x.advances, (y) => y.name === name)
				);
			return;
		case 'build':
			if (x)
				tx.set(
					`${path}.buildings`,
					without(x.buildings, (y) => y.kind === e.data.building && y.name === name)
				);
			return;
		case 'war':
		case 'alliance':
		case 'peace':
			if (x && s.races[e.data.with]) relate(tx, x.id, e.data.with, e.data.old);
			return;
		case 'resurrect':
			if (x) tx.set(`${path}.alive`, false);
			return;
		case 'take':
			if (x) tx.set(`${path}.place`, e.data.was);
			return;
		case 'lost':
			return rise(e.data);
		case 'battle':
			if (e.data.lost) rise(e.data.lost);
	}
}

/** The end of a turn. After the last one the group rolls again. */
export function pass(tx: Tx, how: 'done' | 'skipped' | 'left' = 'done', id: SeatId | null = activeSeat(tx.s)) {
	const p = id ? tx.s.seats[id] : undefined;
	need(p, 'notNow');
	const { low, lowMax } = tx.s.settings.power;
	const bonus = p.power <= low ? Math.min(lowMax, p.low + 1) : 0;
	tx.set(`seats.${p.id}.low`, bonus);
	let next = tx.s.active + 1;
	while (next < tx.s.order.length && tx.s.seats[tx.s.order[next]]?.removed) next++;
	const over = next >= tx.s.order.length;
	if (over) tx.set('order', []);
	tx.set('active', over ? 0 : next);
	tx.log('endTurn', { how, power: p.power, bonus }, { seat: p.id });
}

/** Objectives of the current age. Power that is already due stays due. */
export function openGoals(tx: Tx) {
	if (tx.s.phase !== 'playing') return;
	const { goals } = tx.s.settings.rules;
	if (!goals) {
		if (tx.s.goals) tx.set('goals', null);
	} else if (tx.s.goals?.age !== tx.s.age) {
		const due = tx.s.goals?.due ?? {};
		layGoals(tx);
		tx.set('goals.due', due);
	}
}

/** Whoever leads the world sits at the shared screen and records for everyone. */
export const paperCommands: Record<string, (tx: Tx, c: Command) => void> = {
	/** The world begins, without a map. The dice of the first round come next. */
	begin(tx) {
		need(tx.s.phase === 'waiting', 'started');
		tx.set('phase', 'playing');
		tx.set('startSeq', tx.ctx.seq);
		if (tx.s.settings.names.others === 'auto') tx.set('settings.names.others', 'on');
		tx.log('start', {}, { seat: null });
		openGoals(tx);
	},
	/** The dice of a round. What the group has not rolled itself, the app rolls. */
	dice(tx, c) {
		need(resting(tx.s), 'notNow');
		const s = tx.s;
		tx.set('round', s.round + 1);
		tx.set('ageRound', s.ageRound + 1);
		if (s.round > 0) tx.set('year', s.year + s.settings.ages.years[s.age]);
		joinWaiting(tx);
		const all = players(tx.s);
		const given = (c.rolls ?? {}) as Record<SeatId, any>;
		const eye = (v: unknown) =>
			Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 6 ? (v as number) : tx.roll(1)[0];
		const pair = (v: any) => [eye(v?.[0]), eye(v?.[1])];
		const due = s.goals?.due ?? {};
		const rolls: Game['rolls'] = {};
		for (const p of all) {
			const dice = pair(given[p.id]?.dice);
			const goal = due[p.id] ?? 0;
			let power = p.power + dice[0] + dice[1] + p.low;
			if (s.settings.power.save) power = Math.min(power, Math.max(p.power, s.settings.power.save));
			tx.set(`seats.${p.id}.power`, power + goal);
			rolls[p.id] = { dice, bonus: p.low, ...(goal ? { goal } : {}), start: [] };
		}
		if (Object.keys(due).length) tx.set('goals.due', {});
		const order = orderBy(all, rolls, (p, depth) => pair(given[p.id]?.start?.[depth]));
		tx.set(
			'order',
			order.map((p) => p.id)
		);
		tx.set('active', 0);
		tx.set('rolls', rolls);
		tx.set('turnAt', tx.ctx.now);
		if (tx.s.goals) tx.set('goals.any', false);
		tx.log('round', { rolls, order: tx.s.order }, { seat: null });
	},
	/** An action somebody paid for. If the power is short, the group has already decided. */
	deed(tx, c) {
		need(tx.s.phase === 'playing', 'notNow');
		need(own(c.key), 'bad');
		const by = player(tx.s, c.seat ?? activeSeat(tx.s)).id;
		const key = c.key as CostKey;
		const paid = amount(c.paid) ? c.paid : priceOf(tx.s, key);
		const where = text(c.where, 120);
		const story = text(c.story, 4000);
		const task = TASKS[key]?.includes(c.task) ? c.task : undefined;
		need(!TASKS[key] || task, 'bad');
		const [type, data] = deeds[key]({ tx, c, by, where });
		charge(tx, by, key, paid);
		tx.log(
			type,
			{ ...data, paper: true, key, paid, ...(where ? { where } : {}), ...(story ? { story } : {}) },
			{ seat: by }
		);
	},
	/** Something that happened without a price: a battle, an end, or anything else. */
	happen(tx, c) {
		need(tx.s.phase === 'playing', 'notNow');
		need(Object.hasOwn(free, c.what ?? ''), 'bad');
		const [type, data] = free[c.what](tx, c);
		const where = text(c.where, 120);
		const story = text(c.story, 4000);
		tx.log(
			type,
			{ ...data, paper: true, ...(where ? { where } : {}), ...(story ? { story } : {}) },
			{ seat: type === 'chanceStopped' ? c.by : null }
		);
	},
	/** Corrects an entry or takes it out. The entry itself stays as it was; the chronicle shows the correction. */
	fix(tx, c) {
		const s = tx.s;
		const e = Number.isInteger(c.seq) && c.seq >= s.startSeq ? tx.ctx.entry?.(c.seq)?.what : undefined;
		need(e && fixable(s, e) && !e.data.removed, 'missing');
		const { ref, key = '', paid = 0 } = e.data as { ref?: Ref; key?: string; paid?: number };
		const set: Record<string, any> = {};
		const more: Record<string, any> = {};
		if (c.remove === true) {
			revert(tx, e);
			if (e.seat) charge(tx, e.seat, key, -paid);
			return void tx.log('fix', { of: c.seq, set: { removed: true }, quiet: true });
		}
		const who = c.who === undefined || !e.seat ? e.seat : player(s, c.who).id;
		const cost = amount(c.paid) && e.seat ? c.paid : paid;
		if (e.seat && (who !== e.seat || cost !== paid)) {
			charge(tx, e.seat, key, -paid);
			charge(tx, who!, key, cost);
			set.paid = cost;
			if (who !== e.seat) more.seat = who;
		}
		const x = ref && find(s, ref);
		const path = ref && `${TABLE[ref.t]}.${ref.id}`;
		if (more.seat && x && makes(e.type)) {
			if (ref!.t === 'race') tx.set(`${path}.creators`, [who]);
			else tx.set(`${path}.by`, who);
		}
		if (c.name !== undefined && renames(e)) {
			const name = e.type === 'land' || e.type === 'catastrophe' ? text(c.name, 60) : nameOf(c.name);
			if (name !== e.data.name) {
				set.name = name;
				// Later entries speak of the same thing, so they follow.
				if (makes(e.type)) {
					more.names = [e.data.name, name];
					if (x) tx.set(`${path}.name`, name);
				}
				const list = e.type === 'advance' ? 'advances' : e.type === 'build' ? 'buildings' : '';
				if (list && x)
					tx.set(
						`${path}.${list}`,
						x[list].map((y: any) => (y.name === e.data.name ? { ...y, name } : y))
					);
			}
		}
		if (e.type === 'told' && text(c.name, 300)) set.text = text(c.name, 300);
		if (c.where !== undefined) {
			set.where = text(c.where, 120);
			if (x && makes(e.type)) tx.set(`${path}.where`, set.where);
		}
		if (c.story !== undefined) set.story = text(c.story, 4000);
		tx.log('fix', { of: c.seq, set, ...more, quiet: true });
	},
	/** Sets the power of somebody, if the numbers at the table say something else. */
	power(tx, c) {
		const p = player(tx.s, c.seat);
		need(Number.isInteger(c.to) && Math.abs(c.to) <= 999, 'bad');
		tx.set(`seats.${p.id}.power`, c.to);
		if (Number.isInteger(c.low) && c.low >= 0 && c.low <= 9) tx.set(`seats.${p.id}.low`, c.low);
		tx.log('power', { name: p.name, to: c.to, quiet: true });
	},
	/** One stroke more or less on the tally sheet of the gods. */
	mark(tx, c) {
		const { marks } = tx.s.paper!;
		need(tx.s.phase === 'playing' && Number.isInteger(c.god) && c.god >= 0 && c.god < marks.length, 'bad');
		need(Number.isInteger(c.by) && Math.abs(c.by) <= 9, 'bad');
		tx.set(
			'paper.marks',
			marks.map((m, i) => (i === c.god ? Math.min(99, Math.max(0, m + c.by)) : m))
		);
		tx.log('mark', { god: c.god, quiet: true });
	},
	/** Somebody has fulfilled an open objective. The power comes with the next dice. */
	objective(tx, c) {
		const g = tx.s.goals;
		need(g && g.row.includes(c.card), 'missing');
		const by = player(tx.s, c.seat ?? activeSeat(tx.s)).id;
		const power = VALUE[g.age][c.card];
		const story = text(c.how, 500);
		tx.set('goals.any', true);
		tx.set(`goals.due.${by}`, (g.due[by] ?? 0) + power);
		tx.log('goal', { card: c.card, age: g.age, power, ...(story ? { story } : {}) }, { seat: by });
		drawGoal(tx, c.card);
	},
	/** Another card for an open one: drawn by the app, or the one the group has drawn itself. */
	swap(tx, c) {
		const g = tx.s.goals;
		need(g && g.row.includes(c.card), 'missing');
		if (c.to === undefined) drawGoal(tx, c.card);
		else {
			need(goalCards[g.age].includes(c.to) && !g.row.includes(c.to), 'bad');
			tx.set(
				'goals.row',
				g.row.map((x) => (x === c.card ? c.to : x))
			);
		}
		tx.log('swap', { quiet: true });
	},
	/** The end of an age, or of the world. The gods show their cards, and the strokes turn into power. */
	age(tx, c) {
		const s = tx.s;
		need(resting(s) && s.round > 0, 'notNow');
		const last = s.age === 2;
		const { marks } = s.paper!;
		const n = members(s).filter((p) => p.inGame).length;
		const shown = s.settings.rules.gods ? ((c.gods ?? {}) as Record<SeatId, unknown>) : {};
		const list = players(s).flatMap(
			(p): { seat: SeatId; god: number; marks: number; say?: number; power?: number }[] => {
				const god = shown[p.id];
				if (!Number.isInteger(god) || !(Number(god) in marks)) return [];
				const m = marks[god as number];
				return [
					{ seat: p.id, god: god as number, marks: m, ...(last ? { say: share(m, n) } : { power: reward(m, n) }) }
				];
			}
		);
		need(new Set(list.map((x) => x.god)).size === list.length, 'paperGods');
		for (const x of list) if (x.power) tx.set(`seats.${x.seat}.power`, s.seats[x.seat].power + x.power);
		tx.set('paper.marks', Array(marks.length).fill(0));
		if (last && list.length) {
			const place = Object.keys(s.seats);
			const order = [...list].sort((a, b) => a.marks - b.marks || place.indexOf(b.seat) - place.indexOf(a.seat));
			tx.set('epilogue', { at: 0, list: order.map(({ seat, god, say }) => ({ seat, god, say: say! })) });
		}
		if (list.length) tx.log('gods', { list, marks }, { seat: null });
		if (last) {
			tx.set('phase', 'finished');
			return void tx.log('end', {}, { seat: null });
		}
		tx.set('age', s.age + 1);
		tx.set('ageRound', 0);
		tx.log('age', { age: s.age + 1 }, { seat: null });
		openGoals(tx);
	},
	/** The group wants to go on after all. */
	reopen(tx) {
		need(tx.s.phase === 'finished', 'notNow');
		tx.set('phase', 'playing');
		tx.set('epilogue', null);
		tx.log('reopen', {}, { seat: null });
		openGoals(tx);
	},
	/** Whether the group rolls on the table of events. */
	fate(tx, c) {
		tx.set('paper.fate', c.on === true);
		tx.log('setup', { quiet: true });
	}
};
/** Commands of other worlds that a companion world knows too. Everything else belongs to the map. */
export const shared = new Set([
	...['join', 'leave', 'kick', 'npc', 'takeOver', 'profile', 'forget', 'mute', 'lock', 'host', 'rename'],
	...['setting', 'settings', 'paper', 'player', 'story', 'describe', 'epilogue', 'undo', 'endTurn']
]);
