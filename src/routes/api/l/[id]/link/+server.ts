import { error, type RequestHandler } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { body, member, remember, seatCookie } from '#lib/server/access.ts';
import { newToken } from '#lib/server/crypto.ts';
import { db } from '#lib/server/db.ts';
import * as lobbies from '#lib/server/lobbies.ts';
import { lobby } from '#lib/server/schema.ts';

export const GET: RequestHandler = (e) => {
	const { row, seat } = member(e, e.params.id!);
	return Response.json({ token: e.cookies.get(seatCookie(e.params.id!)), seat, read: row.readToken });
};

/** Renews a rejoin link (your own, or any as host), or creates and revokes the read-only link. */
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat, state } = member(e, id);
	const b = await body(e);
	if (b.read !== undefined) {
		if (seat !== state.host) error(403, 'hostOnly');
		const token = b.read === true ? newToken().slice(0, 24) : null;
		db.update(lobby).set({ readToken: token }).where(eq(lobby.id, id)).run();
		return Response.json({ read: token });
	}
	const target = typeof b.seat === 'string' ? b.seat : seat;
	if (target !== seat && seat !== state.host) error(403, 'hostOnly');
	const token = lobbies.renew(id, target);
	if (!token) error(404, 'missing');
	if (target === seat) remember(e, seatCookie(id), token);
	return Response.json({ token, seat: target });
};
