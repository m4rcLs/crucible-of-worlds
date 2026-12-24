import { error, type RequestHandler } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { body, member } from '#lib/server/access.ts';
import { db } from '#lib/server/db.ts';
import { knownService, vapid } from '#lib/server/notify.ts';
import { push, seat as seats } from '#lib/server/schema.ts';
import { NOTICES } from '#lib/shared.ts';

export const GET: RequestHandler = (e) => {
	const { seat } = member(e, e.params.id!);
	const subs = db.select().from(push).where(eq(push.seat, seat)).all();
	return Response.json({
		key: vapid().publicKey,
		active: subs.map((s) => ({ endpoint: s.endpoint, events: JSON.parse(s.events) }))
	});
};
export const POST: RequestHandler = async (e) => {
	const { seat } = member(e, e.params.id!);
	const b = await body(e);
	const s = b.subscription;
	if (typeof s?.endpoint !== 'string' || s.endpoint.length > 1000 || !knownService(s.endpoint)) error(400, 'push');
	if (typeof s.keys?.p256dh !== 'string' || typeof s.keys?.auth !== 'string') error(400, 'push');
	const events = JSON.stringify(NOTICES.filter((n) => b.events?.includes(n)));
	const keys = JSON.stringify({ p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 100) });
	db.insert(push)
		.values({ endpoint: s.endpoint, seat, keys, events })
		.onConflictDoUpdate({ target: [push.endpoint, push.seat], set: { keys, events } })
		.run();
	if (b.lang === 'en' || b.lang === 'de') db.update(seats).set({ language: b.lang }).where(eq(seats.id, seat)).run();
	return Response.json({ ok: true });
};
export const DELETE: RequestHandler = async (e) => {
	const { seat } = member(e, e.params.id!);
	const b = await body(e);
	db.delete(push)
		.where(and(eq(push.seat, seat), eq(push.endpoint, String(b.endpoint))))
		.run();
	return Response.json({ ok: true });
};
