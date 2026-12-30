import type { Orders } from './engine/field.ts';
import type { Game, GameEvent, SeatId } from './engine/types.ts';

/** An event without its changes, enough for the chronicle. */
export type LogEntry = Omit<GameEvent, 'p'>;
/** Whether the chronicle knows of it. Undoing something of one's own is no news. */
export const known = (e: LogEntry): boolean =>
	e.type === 'story' || e.type === 'fix' || (!e.data.quiet && !(e.type === 'undo' && e.data.why === 'self'));
/** One entry of the chronicle of an old world, as the new one keeps it: age, round, year, the sentence, and stories. */
export interface OldLine {
	a: number;
	r: number;
	y: number;
	en: string;
	de: string;
	told?: string[];
}
export const MAX_LINES = 8000;
export interface ChatLine {
	id: number;
	seat: SeatId;
	event: number | null;
	text: string;
	at: number;
}
/** What only this player may see: the gods they drew, which one they kept, and their orders in battle. */
export interface Own {
	gods: number[];
	kept: number | null;
	/** Orders given in battles that are still waiting for the other side. */
	orders?: Record<string, Orders>;
}
export type StreamMessage =
	| { t: 'own'; own: Own | null }
	| { t: 'events'; events: GameEvent[] }
	/** Something was taken back: entries from `from` on are gone, unless they are kept, and `state` is the world now. */
	| { t: 'back'; from: number; state: Game; events: GameEvent[] }
	| { t: 'reload' }
	| { t: 'chat'; line: ChatLine }
	| { t: 'hide'; id: number }
	| { t: 'presence'; seats: SeatId[] }
	/** Somebody points at the map. Never stored. */
	| { t: 'point'; seat: SeatId; x: number; y: number; tap: boolean }
	| { t: 'pictures'; on: boolean; site: boolean; list: Record<string, string> }
	| { t: 'gone' }
	| { t: 'bye' };

/** What can have a picture. */
export const PICTURE_KINDS = ['race', 'city', 'order', 'avatar'] as const;
export interface MapRef {
	t: 'map';
	id: string;
}
/** A photo of the drawn map in a companion world, one for each age: "map:0" to "map:2". */
export const MAP_PHOTO = /^map:([0-2])$/;
/** Version of the notice that everyone confirms before the first upload. A higher number asks again. */
export const PICTURE_RULES = 1;
/** Longest side in pixels and most bytes of a stored picture. Sharp enough for the large view. */
export const PICTURE_SIDE = 1024;
export const PICTURE_SIZE = 400_000;
/** A photo of a whole map is looked at closely, and there are only three of them. */
export const PHOTO_SIDE = 2048;
export const PHOTO_SIZE = 1_500_000;
export interface Pictures {
	/** Whether players may add pictures here. */
	on: boolean;
	/** Whether this site shows pictures at all. */
	site: boolean;
	/** Creation, such as "avatar:v3", and the version of its picture. */
	list: Record<string, string>;
	/** Whether this player has confirmed the notice. */
	agreed: boolean;
}

export const NOTICES = ['turn', 'vote', 'attack', 'battle'] as const;
/** Takes the ID as Discord copies it, or as a mention. */
export const discordUser = (text: string): string | null => text.trim().match(/^(?:<@!?)?(\d{17,20})>?$/)?.[1] ?? null;
export const DISCORD = ['turn', 'round', 'age', 'race', 'city', 'avatar', 'battle', 'catastrophe', 'vote'] as const;
