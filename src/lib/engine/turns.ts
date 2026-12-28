import type { Tx } from './tx.ts';
import type { Game, Part, SeatId } from './types.ts';

/** Do all players take their turn at the same time? */
export const together = (s: Game): boolean => s.settings.turns.together === true;

/** Everyone who can act right now: one player, or all who have not finished the round yet. */
export function acting(s: Game): SeatId[] {
	if (s.phase !== 'playing' || s.stage !== 'turns') return [];
	if (!together(s)) return s.order[s.active] ? [s.order[s.active]] : [];
	return s.order.filter((id) => s.seats[id] && !s.seats[id].removed && !s.parts[id]?.done);
}

const fresh = (): Part => ({ used: [], deeds: {}, turn: Array(10).fill(0), hexes: [], made: [], goal: false });
const current = (s: Game): Part => ({
	used: s.used,
	deeds: s.deeds,
	turn: s.gods?.turn ?? Array(10).fill(0),
	hexes: s.gods?.hexes ?? [],
	made: s.gods?.made ?? [],
	goal: s.goals?.done ?? false
});

/*
 * When everyone plays at once, the state still holds the details of one turn: that of the player who acted last.
 * The turns of the others wait in `parts`. So all rules that count per turn work the same way in both modes.
 */

/** The world as this player sees it: with their own turn, if they still have one. */
export function turnOf(s: Game, seat: SeatId | null): Game {
	if (!together(s) || s.phase !== 'playing' || s.stage !== 'turns') return s;
	const at = seat && acting(s).includes(seat) ? s.order.indexOf(seat) : -1;
	if (at === s.active) return s;
	const p = (at >= 0 && s.parts[seat!]) || fresh();
	return {
		...s,
		active: at,
		used: p.used,
		deeds: p.deeds,
		undo: [],
		gods: s.gods && { ...s.gods, turn: p.turn, hexes: p.hexes, made: p.made },
		goals: s.goals && { ...s.goals, done: p.goal }
	};
}

/** Puts the turn that is open right now aside. */
function park(tx: Tx) {
	const id = tx.s.order[tx.s.active];
	if (id) tx.set(`parts.${id}`, { ...tx.s.parts[id], ...current(tx.s) });
	tx.set('active', -1);
	tx.set('undo', []);
}
/** Before a player acts, their own turn is opened. Nobody can freely undo what others may have reacted to. */
export function enter(tx: Tx, seat: SeatId | null) {
	const next = turnOf(tx.s, seat);
	if (next === tx.s || next.active < 0) return;
	park(tx);
	tx.set('active', next.active);
	tx.set('used', next.used);
	tx.set('deeds', next.deeds);
	if (next.gods) {
		tx.set('gods.turn', next.gods.turn);
		tx.set('gods.hexes', next.gods.hexes);
		tx.set('gods.made', next.gods.made);
	}
	if (next.goals) tx.set('goals.done', next.goals.done);
}
/** This player has finished the round. */
export function finishPart(tx: Tx, seat: SeatId, low: number) {
	if (tx.s.order[tx.s.active] === seat) park(tx);
	tx.set(`parts.${seat}`, { ...(tx.s.parts[seat] ?? fresh()), done: true, low });
	tx.set('undo', []);
}
