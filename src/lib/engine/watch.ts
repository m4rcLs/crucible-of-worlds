import { feel } from './director.ts';
import { feed } from './gods.ts';
import type { Tx } from './tx.ts';
import type { Act, Game, SeatId } from './types.ts';

/** Follow-ups that nobody did on purpose. */
const SIDE = ['level', 'voteOpen', 'voteEnd', 'ballot', 'change', 'retreat', 'undo'];

/**
 * Looks at everything that happens in the world, for the gods and the objectives.
 * Its changes belong to the event itself, so taking the event back takes them back too.
 */
export function watch(tx: Tx, type: string, d: Record<string, any>, before: Game, seat: SeatId | null) {
	if (tx.s.phase !== 'playing' || !tx.s.map) return;
	feed(tx, type, d, before);
	feel(tx, type, d);
	const id = d.ref?.id as string | undefined;
	const last = id ? tx.s.swing[id] : undefined;
	if (id && ['align', 'eventAlign', 'alignFree'].includes(type)) tx.set(`swing.${id}`, d.dir);
	if (type === 'catastrophe') tx.set('struck', [...new Set([...tx.s.struck, ...d.hexes])]);
	const at = tx.action;
	if (!at || !seat || !tx.s.settings.rules.goals || SIDE.includes(type)) return;
	const { story: _story, fed: _fed, ...rest } = d;
	const act: Act = { seat: at.seat, cmd: tx.ctx.seq, type, do: at.a.do, paid: 0, d: rest };
	if (at.a.order) act.order = at.a.order;
	if (last) act.last = last;
	if (['land', 'climate', 'catastrophe'].includes(type)) {
		const a = before.map!;
		act.was = Object.fromEntries((d.hexes as number[]).map((h) => [h, [a.terrain[h], a.climate[h], a.shaped[h]]]));
	}
	tx.set('acts', [...tx.s.acts, act]);
}
/** The price belongs to everything an action set in motion. */
export function price(tx: Tx, from: number, paid: number) {
	if (tx.s.acts.length > from)
		tx.set(
			'acts',
			tx.s.acts.map((a, i) => (i >= from ? { ...a, paid } : a))
		);
}
