import { error, type RequestHandler } from '@sveltejs/kit';
import { access, body, member, reader } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';
import * as past from '#lib/server/past.ts';

/** The chronicle of the time before, and the worlds before and after this one. */
export const GET: RequestHandler = (e) => {
	const id = e.params.id!;
	const { seat } = reader(e, id);
	limit('history', e.getClientAddress(), 30, 60);
	return Response.json(
		{
			lines: past.linesOf(id),
			// The address of a world is also its invitation, so only players learn it.
			older: seat ? past.older(id) : null,
			younger: seat ? past.younger(id) : []
		},
		{ headers: { 'cache-control': 'no-store' } }
	);
};

/** The new world continues an old one: its map, what was there, and its chronicle. */
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat } = member(e, id);
	limit('past', e.getClientAddress(), 20, 3600);
	const b = await body(e);
	const source = typeof b.source === 'string' && b.source !== id ? b.source : null;
	const old = source ? access(e, source) : null;
	if (old && !old.seat) error(403, 'Only for players of this world');
	const r = lobbies.run(id, seat, { do: 'before', name: b.name, map: b.map, things: b.things });
	// Whoever leads the old world can open it to everyone. Others only link it.
	if (r.ok) past.keep(id, past.readLines(b.lines), source, !!old && old.state.host === old.seat);
	return Response.json(r);
};
