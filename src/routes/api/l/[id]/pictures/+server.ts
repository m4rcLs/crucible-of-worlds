import { error, type RequestHandler } from '@sveltejs/kit';
import { body, member } from '#lib/server/access.ts';
import * as lobbies from '#lib/server/lobbies.ts';
import * as pictures from '#lib/server/pictures.ts';

/** Confirms the notice, or switches uploads on and off. */
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat, state } = member(e, id);
	const b = await body(e);
	if (b.agree === true) pictures.agree(seat);
	if (typeof b.on === 'boolean') {
		if (state.host !== seat && state.gm !== seat) error(403, 'Only for the host');
		pictures.allow(id, b.on);
		lobbies.showPictures(id);
	}
	return Response.json(pictures.pictures(id, seat));
};
