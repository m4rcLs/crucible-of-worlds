import type { Orders } from './engine/field.ts';
import type { GameEvent, SeatId } from './engine/types.ts';

/** An event without its changes, enough for the chronicle. */
export type LogEntry = Omit<GameEvent, 'p'>;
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
	| { t: 'reload' }
	| { t: 'chat'; line: ChatLine }
	| { t: 'hide'; id: number }
	| { t: 'presence'; seats: SeatId[] }
	| { t: 'pictures'; on: boolean; site: boolean; list: Record<string, string> }
	| { t: 'gone' }
	| { t: 'bye' };

/** What can have a picture. */
export const PICTURE_KINDS = ['race', 'city', 'order', 'avatar'] as const;
/** Version of the notice that everyone confirms before the first upload. A higher number asks again. */
export const PICTURE_RULES = 1;
export const PICTURE_SIDE = 512;
export const PICTURE_SIZE = 200_000;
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
export const DISCORD = ['turn', 'round', 'age', 'race', 'city', 'avatar', 'battle', 'catastrophe', 'vote'] as const;
