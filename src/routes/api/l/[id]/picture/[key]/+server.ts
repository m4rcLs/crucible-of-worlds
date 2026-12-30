import { error, type RequestHandler } from '@sveltejs/kit';
import { member, reader } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';
import * as pictures from '#lib/server/pictures.ts';
import { MAP_PHOTO, PHOTO_SIZE, PICTURE_SIZE } from '#lib/shared.ts';

/** Only for players and guests of this world. */
export const GET: RequestHandler = (e) => {
	reader(e, e.params.id!);
	const x = pictures.read(e.params.id!, e.params.key!);
	if (!x) error(404, 'No picture');
	return new Response(new Uint8Array(x.body), {
		headers: {
			'content-type': x.mime,
			'x-content-type-options': 'nosniff',
			'content-security-policy': "default-src 'none'; sandbox",
			'cross-origin-resource-policy': 'same-origin',
			// The address changes with the picture.
			'cache-control': 'private, max-age=86400, immutable'
		}
	});
};
export const POST: RequestHandler = async (e) => {
	const [id, key] = [e.params.id!, e.params.key!];
	const { seat, state } = member(e, id);
	if (!pictures.may(state, seat, key)) error(403, 'rights');
	limit('picture', e.getClientAddress(), 60, 3600);
	if (Number(e.request.headers.get('content-length') ?? 0) > (MAP_PHOTO.test(key) ? PHOTO_SIZE : PICTURE_SIZE))
		error(400, 'size');
	const problem = pictures.put(id, seat, key, new Uint8Array(await e.request.arrayBuffer()));
	if (problem) error(400, problem);
	lobbies.showPictures(id);
	return Response.json({ ok: true });
};
export const DELETE: RequestHandler = (e) => {
	const [id, key] = [e.params.id!, e.params.key!];
	const { seat, state } = member(e, id);
	if (!pictures.may(state, seat, key)) error(403, 'rights');
	pictures.drop(id, key);
	lobbies.showPictures(id);
	return Response.json({ ok: true });
};
