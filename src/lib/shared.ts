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
/** What only this player may see: the gods they drew, and which one they kept. */
export interface Own {
	gods: number[];
	kept: number | null;
}
export type StreamMessage =
	| { t: 'own'; own: Own | null }
	| { t: 'events'; events: GameEvent[] }
	| { t: 'reload' }
	| { t: 'chat'; line: ChatLine }
	| { t: 'hide'; id: number }
	| { t: 'presence'; seats: SeatId[] }
	| { t: 'gone' }
	| { t: 'bye' };

export const NOTICES = ['turn', 'vote', 'attack', 'battle'] as const;
export const DISCORD = ['turn', 'round', 'age', 'race', 'city', 'avatar', 'battle', 'catastrophe', 'vote'] as const;
