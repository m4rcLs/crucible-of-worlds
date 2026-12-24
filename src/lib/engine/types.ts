import type { Building, Calling, Climate, Form, Kind, KindState, Terrain, Tier } from './catalog.ts';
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
}

interface Thing {
	id: string;
	name: string;
	desc: string;
	/** No longer exists, but stays readable in the lore. */
	gone: boolean;
	since: number;
}

export interface Race extends Thing {
	kind: Kind | 'custom';
	custom: string;
	style: string;
	parent: string | null;
	creators: SeatId[];
	align: number;
	home: number;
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
	kind: 'quick' | 'duel';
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
	phase: 'bonuses' | 'choice';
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
	| { k: 'object'; seq: number; reason: string; entry: string | null }
	| { k: 'rollback'; seq: number; reason: string }
	| { k: 'skip'; seat: SeatId }
	| { k: 'host'; seat: SeatId }
	| { k: 'reopen' }
	| { k: 'align'; target: Ref; dir: 1 | -1; why: string }
	| { k: 'bonus'; battle: string; mod: number; on: boolean };

export interface Vote {
	id: string;
	subject: Subject;
	by: SeatId | null;
	eligible: SeatId[];
	ballots: Record<SeatId, boolean>;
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
	age: number;
	round: number;
	ageRound: number;
	year: number;
	stage: 'turns' | 'battles';
	order: SeatId[];
	active: number;
	turnAt: number;
	rolls: Record<SeatId, { dice: number[]; bonus: number; start: number[][] }>;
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
	/** Seat that issued the command starting at this event. */
	issuer?(seq: number): SeatId | null;
}

export type Decision =
	{ ok: true; events: GameEvent[]; state: Game } | { ok: false; code: string; params: Record<string, any> };
