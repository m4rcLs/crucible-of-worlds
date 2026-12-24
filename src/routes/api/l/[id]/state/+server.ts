import type { RequestHandler } from '@sveltejs/kit';
import { reader } from '#lib/server/access.ts';
import * as lobbies from '#lib/server/lobbies.ts';

export const GET: RequestHandler = (e) => {
	const id = e.params.id!;
	const { seat, row } = reader(e, id);
	return Response.json(
		{ ...lobbies.view(id, seat), me: seat, code: seat ? row.code : null, warned: row.warnedAt },
		{ headers: { 'cache-control': 'no-store' } }
	);
};
