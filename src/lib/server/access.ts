import { error, type RequestEvent } from '@sveltejs/kit';
import * as lobbies from './lobbies.ts';
import { related } from './past.ts';

const YEAR = 400 * 86_400;
export const seatCookie = (id: string) => `cow_${id}`;
export const viewCookie = (id: string) => `cowv_${id}`;

type Ev = Pick<RequestEvent, 'cookies' | 'url'>;

export function remember(e: Ev, name: string, value: string) {
	e.cookies.set(name, value, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: e.url.protocol === 'https:',
		maxAge: YEAR
	});
}

/** Two worlds that follow each other are open to the players of both. */
const kin = (e: Ev, id: string) =>
	related(id).some((other) => {
		const seat = lobbies.seatOf(other, e.cookies.get(seatCookie(other)));
		const place = seat ? lobbies.get(other)?.state.seats[seat] : undefined;
		return !!place && !place.removed;
	});

export function access(e: Ev, id: string) {
	const row = lobbies.row(id);
	if (!row) error(404, 'This world does not exist');
	const seat = lobbies.seatOf(id, e.cookies.get(seatCookie(id)));
	const lobby = lobbies.get(id)!;
	const known = seat && lobby.state.seats[seat] ? seat : null;
	const place = known ? lobby.state.seats[known] : null;
	// An NPC god may keep the place warm until its player returns.
	const player = place && !place.removed && !place.npc ? known : null;
	const viewer = (!!row.readToken && e.cookies.get(viewCookie(id)) === row.readToken) || (!player && kin(e, id));
	return { row, lobby, state: lobby.state, seat: player, former: known && !player ? known : null, viewer };
}
export function reader(e: Ev, id: string) {
	const a = access(e, id);
	if (!a.seat && !a.viewer) error(403, 'Only for players of this world');
	return a;
}
export function member(e: Ev, id: string) {
	const a = access(e, id);
	if (!a.seat) error(403, 'Only for players of this world');
	return { ...a, seat: a.seat };
}
export function host(e: Ev, id: string) {
	const a = member(e, id);
	if (a.state.host !== a.seat) error(403, 'Only for the host');
	return a;
}
export async function body(e: { request: Request }): Promise<any> {
	try {
		const v = await e.request.json();
		if (v && typeof v === 'object') return v;
	} catch {
		/* handled below */
	}
	error(400, 'Bad request');
}
