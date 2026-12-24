import type { RequestHandler } from '@sveltejs/kit';
import { host, seatCookie } from '#lib/server/access.ts';
import * as lobbies from '#lib/server/lobbies.ts';

/** The host deletes the world for everyone. */
export const DELETE: RequestHandler = (e) => {
	const id = e.params.id!;
	host(e, id);
	lobbies.remove(id);
	e.cookies.delete(seatCookie(id), { path: '/' });
	return Response.json({ ok: true });
};
