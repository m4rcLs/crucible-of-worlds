import { error, type RequestHandler } from '@sveltejs/kit';
import { body, member } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';

const FAR = 100_000;

/** Shows everyone where this player points. It is passed on and forgotten. */
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat, state } = member(e, id);
	limit('point', seat, 60, 4);
	if (state.seats[seat].muted) error(403, 'muted');
	const b = await body(e);
	const [x, y] = [b.x, b.y].map((v) => (typeof v === 'number' && Math.abs(v) < FAR ? Math.round(v) : NaN));
	if (Number.isNaN(x + y)) error(400, 'point');
	lobbies.broadcast(id, { t: 'point', seat, x, y, tap: b.tap === true });
	return Response.json({ ok: true });
};
