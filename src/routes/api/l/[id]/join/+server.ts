import { error, type RequestHandler } from '@sveltejs/kit';
import { access, body, remember, seatCookie } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';

/** Takes a new seat, or continues a seat its player has left. */
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	limit('join', e.getClientAddress(), 30, 600);
	const a = access(e, id);
	const b = await body(e);
	if (a.seat) return Response.json({ seat: a.seat });
	const profile = { name: b.name, color: b.color, symbol: b.symbol };
	if (a.former) {
		const r = lobbies.run(id, a.former, { do: 'takeOver', seat: a.former, ...profile });
		if (!r.ok) error(400, r.code);
		return Response.json({ seat: a.former });
	}
	// At a table with paper, a phone takes the seat of somebody who has played without a device so far.
	if (typeof b.seat === 'string') {
		const place = a.state.seats[b.seat];
		if (!a.state.paper || a.state.locked || !place?.table || place.removed) error(400, 'missing');
		const { name, color, symbol } = place;
		const r = lobbies.run(id, null, { do: 'takeOver', seat: b.seat, name, color, symbol });
		const own = r.ok && lobbies.renew(id, b.seat);
		if (!own) error(400, 'missing');
		remember(e, seatCookie(id), own);
		return Response.json({ seat: b.seat });
	}
	const { seat, token } = lobbies.addSeat(id, b.lang === 'de' ? 'de' : 'en');
	const r = lobbies.run(id, seat, { do: 'join', ...profile });
	if (!r.ok) {
		lobbies.dropSeat(seat);
		error(400, r.code);
	}
	remember(e, seatCookie(id), token);
	return Response.json({ seat });
};
