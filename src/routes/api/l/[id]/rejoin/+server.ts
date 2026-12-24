import { error, type RequestHandler } from '@sveltejs/kit';
import { access, body, remember, seatCookie } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';

/** The token comes from the part of the link after "#", which browsers never send by themselves. */
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	limit('rejoin', e.getClientAddress(), 20, 300);
	access(e, id);
	const { token } = await body(e);
	const seat = typeof token === 'string' ? lobbies.seatOf(id, token) : null;
	if (!seat) error(403, 'link');
	remember(e, seatCookie(id), token);
	return Response.json({ seat });
};
