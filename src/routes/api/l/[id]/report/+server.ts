import type { RequestHandler } from '@sveltejs/kit';
import { body, reader } from '#lib/server/access.ts';
import { db } from '#lib/server/db.ts';
import { read } from '#lib/server/pictures.ts';
import { limit } from '#lib/server/limit.ts';
import { report } from '#lib/server/schema.ts';

export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat } = reader(e, id);
	limit('report', e.getClientAddress(), 5, 3600);
	const b = await body(e);
	const about = typeof b.picture === 'string' && read(id, b.picture) ? `[picture ${b.picture}] ` : '';
	const reason = (
		about +
		String(b.reason ?? '')
			.trim()
			.slice(0, 2000)
	).trim();
	if (reason) {
		db.insert(report).values({ lobby: id, seat, reason, at: Date.now() }).run();
		console.warn(JSON.stringify({ at: new Date().toISOString(), msg: 'report', lobby: id }));
	}
	return Response.json({ ok: true });
};
