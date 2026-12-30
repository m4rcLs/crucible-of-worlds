import type { RequestHandler } from '@sveltejs/kit';
import { body, member, seatCookie } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';

const internal = new Set(['join', 'takeOver', 'timeout']);

export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat, state } = member(e, id);
	limit('cmd', seat, 60, 10);
	const b = await body(e);
	const command = b.command;
	if (!command || typeof command !== 'object' || typeof command.do !== 'string' || internal.has(command.do))
		return Response.json({ ok: false, code: 'bad', params: {} });
	// Somebody without a device also gets a seat of their own, so that a phone can take it over later.
	const extra = command.do === 'player' && state.paper ? lobbies.addSeat(id, state.lang).seat : undefined;
	if (command.do === 'player') command.id = extra;
	const receipt = typeof b.id === 'string' && b.id.length <= 60 ? b.id : undefined;
	const r = lobbies.run(id, seat, command, receipt);
	if (extra && !lobbies.get(id)?.state.seats[extra]) lobbies.dropSeat(extra);
	if (r.ok && command.do === 'leave') e.cookies.delete(seatCookie(id), { path: '/' });
	return Response.json(r);
};
