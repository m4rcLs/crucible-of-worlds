import { sqlite } from '#lib/server/db.ts';

export const GET = () => {
	sqlite.prepare('select 1').get();
	return Response.json({ ok: true });
};
