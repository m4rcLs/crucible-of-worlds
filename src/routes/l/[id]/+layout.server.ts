import { access } from '#lib/server/access.ts';
import * as lobbies from '#lib/server/lobbies.ts';
import { members } from '#lib/engine/index.ts';

export const load = (e: any) => {
	const id = e.params.id as string;
	const a = access(e, id);
	const s = a.state;
	const view =
		a.seat || a.viewer
			? { ...lobbies.view(id, a.seat), me: a.seat, code: a.seat ? a.row.code : null, warned: a.row.warnedAt }
			: null;
	return {
		id,
		view,
		invite: {
			name: s.name,
			lang: s.lang,
			phase: s.phase,
			former: a.former ? s.seats[a.former].name : null,
			open:
				!s.locked &&
				members(s).length < 8 &&
				s.phase !== 'finished' &&
				(s.phase !== 'playing' || s.settings.turns.late),
			paper: !!s.paper,
			/** People at the shared screen who can go on with a phone of their own. */
			seats:
				s.paper && !s.locked
					? members(s)
							.filter((p) => p.table)
							.map(({ id, name, color, symbol }) => ({ id, name, color, symbol }))
					: [],
			players: members(s).map(({ name, color, symbol }) => ({ name, color, symbol }))
		}
	};
};
