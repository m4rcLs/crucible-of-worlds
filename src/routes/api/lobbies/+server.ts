import { error, type RequestHandler } from '@sveltejs/kit';
import { body, remember, seatCookie } from '#lib/server/access.ts';
import { limit } from '#lib/server/limit.ts';
import * as lobbies from '#lib/server/lobbies.ts';

/** Creates a world with its first player. */
export const POST: RequestHandler = async (e) => {
	limit('create', e.getClientAddress(), 12, 3600);
	const b = await body(e);
	const lang = b.lang === 'de' ? 'de' : 'en';
	const name = typeof b.name === 'string' ? b.name.trim().slice(0, 60) : '';
	if (!name) error(400, 'name');
	const id = lobbies.create(name, lang, b.practice === true);
	const { seat, token } = lobbies.addSeat(id, b.playerLang === 'de' ? 'de' : 'en');
	const r = lobbies.run(id, seat, { do: 'join', name: b.player, color: b.color, symbol: b.symbol });
	if (!r.ok) {
		lobbies.remove(id);
		error(400, r.code);
	}
	if (b.paper === true) lobbies.run(id, seat, { do: 'paper', on: true });
	if (b.practice === true) {
		// A practice world for one person starts right away with a small map.
		const seed = Math.floor(Math.random() * 1e9);
		lobbies.run(id, seat, {
			do: 'setting',
			values: [
				['map.w', 24],
				['map.h', 16],
				['ages.min.0', 1],
				['ages.min.1', 1],
				['ages.min.2', 1],
				['power.start', 15],
				['rules.avatars', true],
				['rules.citySize', true]
			]
		});
		lobbies.run(id, seat, { do: 'gen', seed, template: 'random' });
		for (let i = 0; i < 5; i++) lobbies.run(id, seat, { do: 'advance' });
	}
	remember(e, seatCookie(id), token);
	return Response.json({ id, seat });
};
