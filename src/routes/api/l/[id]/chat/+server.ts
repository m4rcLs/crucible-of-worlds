import { error, type RequestHandler } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { body, member } from '#lib/server/access.ts';
import { db } from '#lib/server/db.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';
import { chat } from '#lib/server/schema.ts';

export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat, state } = member(e, id);
	limit('chat', seat, 10, 15);
	if (state.seats[seat].muted) error(403, 'muted');
	const b = await body(e);
	const text = typeof b.text === 'string' ? b.text.trim().slice(0, 1000) : '';
	if (!text) error(400, 'text');
	const event = Number.isInteger(b.event) && b.event > 0 ? b.event : null;
	const line = db.insert(chat).values({ lobby: id, seat, text, event, at: Date.now() }).returning().get();
	lobbies.broadcast(id, { t: 'chat', line: lobbies.line(line) });
	return Response.json({ ok: true });
};

/** Own messages, or any message for the host. */
export const DELETE: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat, state } = member(e, id);
	const n = Number(e.url.searchParams.get('id'));
	const own = seat === state.host ? undefined : eq(chat.seat, seat);
	const r = db
		.update(chat)
		.set({ hidden: true, text: '' })
		.where(and(eq(chat.lobby, id), eq(chat.id, n), own))
		.run();
	if (r.changes) lobbies.broadcast(id, { t: 'hide', id: n });
	return Response.json({ ok: r.changes > 0 });
};
