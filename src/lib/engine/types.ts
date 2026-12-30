import type { Building, Calling, Climate, Form, Gift, Kind, KindState, Temper, Terrain, Tier } from './catalog.ts';
import type { Drill, Field, Troops } from './field.ts';
import type { CostKey, Settings } from './settings.ts';

export const ENGINE_VERSION = 1;

export type SeatId = string;
export type Phase = 'waiting' | 'palette' | 'races' | 'lands' | 'map' | 'playing' | 'finished';
export type Lang = 'en' | 'de';
export type Leaning = 'chaotic' | 'neutral' | 'lawful';

export interface Seat {
	id: SeatId;
	name: string;
	color: string;
	symbol: string;
	ready: boolean;
	removed: boolean;
	muted: boolean;
	/** Takes part in rounds. Late joiners start with the next one. */
	inGame: boolean;
	power: number;
	low: number;
	pledge: { to: SeatId; amount: number } | null;
	spent: Partial<Record<CostKey, number>>;
	/** A god without a person behind it. The server plays it. */
	npc?: { temper: Temper };
	/** In a companion world: sits at the shared screen and has no device of its own. */
	table?: true;
}

export interface PaletteEntry {
	id: string;
	list: 'yes' | 'no';
	text: string;
	by: SeatId;
}

export interface GenSettings {
	seed: number;
	template: 'random' | 'one' | 'two' | 'islands' | 'inland' | 'blank';
	/** Share of land in percent. */
	land: number;
	/** Ragged coasts, 0 to 100. */
	rough: number;
	mountains: number;
	rivers: number;
	/** Share of the land that starts with other lands than the usual one, in percent. Older worlds do not have it. */
	mixed?: number;
}

export interface River {
	id: string;
	name: string;
	hexes: number[];
}
export interface Place {
	id: string;
	name: string;
	kind: string;
	hexes: number[];
	by: SeatId | null;
	/** Set for a named region; landmarks have exactly one hex. */
	region: boolean;
}

export interface WorldMap {
	w: number;
	h: number;
	seed: number;
	terrain: Terrain[];
	climate: Climate[];
	align: number[];
	/** Race that holds the hex. */
	owner: (string | null)[];
	/** Who shaped it last. */
	shaped: (SeatId | null)[];
	rivers: Record<string, River>;
	places: Record<string, Place>;
}

export interface Advance {
	name: string;
	military: boolean;
	sea: boolean;
	/** Helps in battle on this terrain. */
	terrain: Terrain | null;
	/** Troops it makes possible, if the player has said so. */
	drill?: Drill;
}

interface Thing {
	id: string;
	name: string;
	desc: string;
	/** No longer exists, but stays readable in the lore. */
	gone: boolean;
	since: number;
	/** Its place on the drawn map, in words. Only in companion worlds. */
	where?: string;
}

export interface Race extends Thing {
	kind: Kind | 'custom';
	custom: string;
	style: string;
	parent: string | null;
	creators: SeatId[];
	align: number;
	home: number;
	/** The people of the time before from which it descends. */
	from?: string;
	advances: Advance[];
	relations: Record<string, 'war' | 'alliance'>;
}

export interface City extends Thing {
	hex: number;
	race: string;
	by: SeatId;
	align: number;
	/** 0 = ruin. */
	level: number;
	calmSince: number;
	grownBy: number;
	buildings: { kind: Building; name: string }[];
	advances: Advance[];
}

export interface Order extends Thing {
	race: string;
	by: SeatId;
	kind: string;
	religious: boolean;
	hex: number;
	align: number;
}

export interface Army extends Thing {
	race: string;
	home: string;
	by: SeatId;
	hex: number;
	align: number;
	state: 'ready' | 'scattered';
	leader: string | null;
	/** Its troops, if battles are fought with orders. */
	troops?: Troops;
}

/** When a strength, weakness or artifact counts. */
export type Condition =
	| { on: 'always' | 'attack' | 'defence' | 'lead' }
	| { on: 'form'; is: Form }
	| { on: 'calling'; is: Calling }
	| { on: 'terrain'; is: Terrain }
	| { on: 'climate'; is: Climate };

export interface Quality {
	name: string;
	when: Condition;
}
export interface Mark {
	name: string;
	good: boolean;
	/** Last round in which it counts; 0 = permanent. */
	until: number;
}

export interface Avatar extends Thing {
	epithet: string;
	by: SeatId;
	hex: number;
	race: string | null;
	order: string | null;
	form: Form;
	calling: Calling;
	tier: Tier;
	level: number;
	levelled: number;
	align: number;
	strengths: Quality[];
	weaknesses: Quality[];
	marks: Mark[];
	alive: boolean;
	madeRace: boolean;
}

export interface Artifact extends Thing {
	kind: string;
	by: SeatId;
	bonus: 1 | -1;
	when: Condition;
	place: { t: 'avatar' | 'city' | 'order'; id: string } | { t: 'hex'; id: number };
	equipped: boolean;
	history: { round: number; text: string; who: string }[];
}

export type Thingy = 'race' | 'city' | 'order' | 'army' | 'avatar' | 'artifact';
export interface Ref {
	t: Thingy;
	id: string;
}

export interface Pending {
	id: string;
	seat: SeatId;
	action: Action;
	declared: number;
	due: number;
	attack: boolean;
	hurried: number;
	paid?: number;
}

export interface Mod {
	id: number;
	side: 'a' | 'd';
	key: string;
	value: number;
	note: string;
	on: boolean;
	/** Settled by GM or vote; can no longer be changed. */
	fixed: boolean;
	by: SeatId | null;
}

export interface Battle {
	id: string;
	kind: 'quick' | 'duel' | 'field';
	hex: number;
	att: SeatId;
	def: SeatId;
	/** Armies, or one avatar each in a duel. */
	a: string[];
	d: string[];
	city: string | null;
	fought: Record<string, number>;
	mods: Mod[];
	ok: { a: boolean; d: boolean };
	phase: 'bonuses' | 'orders' | 'choice';
	field?: Field;
	winner: 'a' | 'd' | null;
	margin: number;
	losers: string[];
}

export type Subject =
	| { k: 'preset'; preset: string }
	| { k: 'kind'; kind: Kind; state: KindState }
	| { k: 'terrain'; id: Terrain; on: boolean }
	| { k: 'climate'; id: Climate; on: boolean }
	| { k: 'landPreset'; preset: 'all' | 'real' }
	| { k: 'default'; terrain?: Terrain; climate?: Climate }
	| { k: 'setting'; path: string; value: string | number | boolean }
	| { k: 'paletteAdd'; list: 'yes' | 'no'; text: string }
	| { k: 'paletteRemove'; id: string; text: string }
	| { k: 'paletteKeep'; id: string; text: string }
	| { k: 'object'; seq: number; reason: string; entry?: Entry | null }
	| { k: 'rollback'; seq: number; reason: string; entry?: Entry | null }
	| { k: 'skip'; seat: SeatId }
	| { k: 'host'; seat: SeatId }
	| { k: 'reopen' }
	| { k: 'align'; target: Ref; dir: 1 | -1; why: string }
	| { k: 'bonus'; battle: string; mod: number; on: boolean };

/** What a player did in the current turn, for the objectives. */
export interface Act {
	seat: SeatId;
	/** First event of the command. */
	cmd: number;
	type: string;
	do: string;
	order?: string;
	paid: number;
	d: Record<string, any>;
	/** Terrain, climate and shaper of every hex it touched, before. */
	was?: Record<number, [Terrain, Climate, SeatId | null]>;
	/** Direction in which the target last moved before. */
	last?: number;
}
export type Suit = 'h' | 's';

/** Public part of the god personas. Who plays which god is only known to the server. */
export interface Gods {
	/** Counts the draws of this world. */
	deal: number;
	age: number;
	/** Round of the draw. Until it ends, players choose which god they keep. */
	round: number;
	/** Players at the draw. */
	n: number;
	/** Places in the hidden pack, never the gods themselves. */
	cards: Record<SeatId, { at: number[] } | { rest: number }>;
	marks: number[];
	/** How often each god was fed in this turn. */
	turn: number[];
	/** Shaped in this turn. */
	hexes: number[];
	/** Rivers created in this turn. */
	made: number[];
}
export interface Goals {
	age: number;
	row: string[];
	/** Shuffles so far, and cards drawn since the last one. */
	pile: Record<Suit, [number, number]>;
	/** One objective per turn. */
	done: boolean;
	/** Has anyone fulfilled one in this round? */
	any: boolean;
	/** Power that comes with the next dice. */
	due: Record<SeatId, number>;
}
export interface Prophecy {
	id: string;
	by: SeatId;
	text: string;
	round: number;
	/** Turn in which it was spoken. */
	turn: number;
	done: boolean;
}
export interface Epilogue {
	at: number;
	list: { seat: SeatId; god: number; say: number }[];
}

/** A companion world: played on paper, recorded here. */
export interface Paper {
	/** Strokes on the tally sheet, one number for each god of this age. */
	marks: number[];
	/** Whether the group rolls on the table of events at the start of a round. */
	fate: boolean;
}

export type Invention = 'people' | 'artifact' | 'advance';
/** Where an event strikes: a place, and the thing or the two peoples it is about. */
export interface Spot {
	hex: number;
	hexes: number[];
	ref?: Ref;
	other?: Ref;
}
/** An event that has been announced and happens at the end of the round. */
export interface Omen extends Spot {
	id: string;
	key: string;
	round: number;
	/** 1 is good, -1 is bad, 0 is neither. */
	mood: 1 | 0 | -1;
	/** How heavily it weighs, from 1 to 3. */
	weight: number;
	/** Names of what it is about, and of its place. */
	name: string;
	with: string;
	place: Whereabouts;
	/** Prices of the answers. */
	prevent: number;
	redirect: number;
	/** What each god has given to prevent it. */
	paid: Record<SeatId, number>;
	moved: SeatId | null;
	/** Who makes something of it. */
	use: { seat: SeatId; gift: Gift; action: Action; paid: number } | null;
}
export interface Whereabouts {
	k: 'city' | 'region' | 'race' | 'sea' | 'wild';
	name?: string;
	/** Where nothing has a name: the part of the world, from "nw" to "se", or "c" for its middle. */
	at?: string;
}
/** The storyteller's memory. */
export interface Director {
	/** Rounds of this age without an event. */
	quiet: number;
	/** What wars, losses and catastrophes have left behind. */
	heat: number;
	/** Events of this age so far. */
	told: number;
	/** The latest events, newest first, with the peoples and gods a bad one has struck. */
	last: { key: string; mood: number; weight: number; round: number; races: string[]; hit: string[]; seats: SeatId[] }[];
	/** What was announced lately, newest first, also if it never happened. */
	seen?: string[];
	omen: Omen | null;
}

export interface Vote {
	id: string;
	subject: Subject;
	/** Where players can want different things on the same matter: everything proposed so far. */
	options?: Subject[];
	by: SeatId | null;
	eligible: SeatId[];
	/** Yes or no, or the number of an option. No then means that everything stays as it is. */
	ballots: Record<SeatId, boolean | number>;
	unanimous: boolean;
	round: number;
}

export interface Game {
	v: number;
	name: string;
	lang: Lang;
	phase: Phase;
	host: SeatId;
	gm: SeatId | null;
	locked: boolean;
	settings: Settings;
	seats: Record<SeatId, Seat>;
	palette: { entries: PaletteEntry[]; order: SeatId[]; turn: number; last: boolean; done: boolean };
	raceList: { preset: string; any: boolean; kinds: Record<Kind, KindState> };
	lands: {
		terrains: Record<Terrain, boolean>;
		climates: Record<Climate, boolean>;
		terrain: Terrain;
		climate: Climate;
	};
	gen: GenSettings;
	map: WorldMap | null;
	/** Map comes from a world file; the generator is not used. */
	imported: boolean;
	/** The world of a thousand years ago, if this one continues it. Older worlds do not have the field. */
	before?: Before | null;
	/** Set if the group plays on paper. Such a world has no map. Older worlds do not have the field. */
	paper?: Paper | null;
	age: number;
	round: number;
	ageRound: number;
	year: number;
	stage: 'turns' | 'battles';
	order: SeatId[];
	active: number;
	turnAt: number;
	rolls: Record<SeatId, { dice: number[]; bonus: number; goal?: number; start: number[][] }>;
	ageWish: SeatId[];
	races: Record<string, Race>;
	cities: Record<string, City>;
	orders: Record<string, Order>;
	armies: Record<string, Army>;
	avatars: Record<string, Avatar>;
	artifacts: Record<string, Artifact>;
	pending: Record<string, Pending>;
	battles: Record<string, Battle>;
	votes: Record<string, Vote>;
	gods: Gods | null;
	deals: number;
	/** Players who have chosen one of their two gods, as "<draw>:<seat>". */
	chosen: Record<string, true>;
	goals: Goals | null;
	acts: Act[];
	/** Hexes that a catastrophe has ever struck. */
	struck: number[];
	/** Direction in which the alignment of something last moved. */
	swing: Record<string, number>;
	prophecies: Record<string, Prophecy>;
	/** The Director, while there is one. Older worlds do not have the field. */
	director?: Director | null;
	epilogue: Epilogue | null;
	/** The turns of the other players, if everyone plays at once. */
	parts: Record<SeatId, Part>;
	/** Limits that count per turn, such as "corrupt:r3". */
	used: string[];
	/** Free further mortal deeds, by avatar. */
	deeds: Record<string, 'mortal' | 'immortal'>;
	/** First event of each command that can still be undone freely. */
	undo: number[];
	/** First event of the game itself. Nothing before it can be rolled back. */
	startSeq: number;
	nextId: number;
}

/** Something from the time before, and what has become of it. */
export interface Relic {
	id: string;
	t: 'race' | 'city' | 'order' | 'avatar' | 'artifact';
	/** What it was called, and what is left of the name. */
	name: string;
	now: string;
	fate: string;
	kind: string;
	custom: string;
	style: string;
	/** The people it belonged to. */
	of: string;
	/** Where it was, and where its sign or rumour is now. */
	from: number;
	hex: number;
	level: number;
	align: number;
	/** Already gone when the old world ended. */
	lost: boolean;
	bonus?: 1 | -1;
	when?: Condition;
	/** The new people or the found artifact it has become. */
	taken?: string;
	/** Where a hidden artifact can lie, and where somebody has already looked. */
	sites?: number[];
	sought?: number[];
}
export interface Before {
	name: string;
	seed: number;
	wear: 'none' | 'little' | 'much';
	/** The old map, until the new world begins. */
	land: WorldMap | null;
	things: Record<string, Relic>;
}

/** What counts for one player's turn, while someone else acted last. */
export interface Part {
	used: string[];
	deeds: Game['deeds'];
	/** How often each god was fed, and which hexes were changed or became rivers. */
	turn: number[];
	hexes: number[];
	made: number[];
	/** An objective has been fulfilled. */
	goal: boolean;
	done?: boolean;
	/** The bonus for low power from before, in case the player goes on after all. */
	low?: number;
}

/** What a player does with their power. `via` names the avatar who performs it. */
export type Action = { do: string; via?: string; reason?: string; story?: string; [key: string]: any };

export interface CostItem {
	key: string;
	value: number;
	params?: Record<string, string | number>;
}

export type Command = { do: string; [key: string]: any };

/** Dotted path and new value. Without a value the entry is removed. */
export type Patch = [path: string] | [path: string, value: unknown];

export interface GameEvent {
	seq: number;
	v: number;
	type: string;
	seat: SeatId | null;
	/** First event of the command it belongs to. */
	cmd: number;
	at: number;
	age: number;
	round: number;
	year: number;
	data: Record<string, any>;
	p: Patch[];
	/** Dice were rolled, so it cannot be undone freely. */
	dice?: true;
	/** Survives undo and rollback, for example joining. */
	keep?: true;
}

/** What happened, as far as the chronicle needs it to tell of it later. */
export type Entry = Pick<GameEvent, 'type' | 'seat' | 'age' | 'round' | 'year' | 'data'>;

/** What only the server knows. It never becomes part of the state or of an event. */
export interface Hidden {
	/** Fixed, secret order of the cards 0 to n - 1 of a pack. */
	order(pack: string, n: number): number[];
	/** Which of the two gods of a draw a player kept. */
	kept(deal: number, seat: SeatId): number | null;
	/** Orders a player gave with this event. The other side does not know them yet. */
	orders(seq: number, seat: SeatId): unknown;
}

export interface Context {
	seat: SeatId | null;
	now: number;
	seq: number;
	/** One six-sided die. */
	d6(): number;
	/** Number from 0 up to but not including 1. */
	random(): number;
	/** Is this event the start of a command that has not been taken back? */
	isStart?(seq: number): boolean;
	/** What the command starting at this event did, and how many steps it and everything after it are. */
	entry?(seq: number): { what: Entry; steps: number; seats?: SeatId[]; round?: boolean } | undefined;
	hidden?: Hidden;
	/** Invents a name that is not used yet, for what the Director brings into the world. */
	invent?(kind: Invention, style: string, lang: Lang, used: string[]): string;
	/** Seat that issued the command starting at this event. */
	issuer?(seq: number): SeatId | null;
}

export type Decision =
	{ ok: true; events: GameEvent[]; state: Game } | { ok: false; code: string; params: Record<string, any> };
