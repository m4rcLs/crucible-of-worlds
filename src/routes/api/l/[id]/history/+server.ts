import type { RequestHandler } from '@sveltejs/kit';
import { reader } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';

export const GET: RequestHandler = (e) => {
	const id = e.params.id!;
	reader(e, id);
	limit('history', e.getClientAddress(), 30, 60);
	return Response.json(lobbies.history(id), { headers: { 'cache-control': 'no-store' } });
};
