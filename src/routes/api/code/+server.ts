import { error, type RequestHandler } from '@sveltejs/kit';
import { body } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';

/** Short codes only work until the game starts. */
export const POST: RequestHandler = async (e) => {
	limit('code', e.getClientAddress(), 15, 300);
	const { code } = await body(e);
	const row = typeof code === 'string' ? lobbies.byCode(code.trim()) : undefined;
	if (!row || row.status === 'playing' || row.status === 'finished') error(404, 'code');
	return Response.json({ id: row.id });
};
