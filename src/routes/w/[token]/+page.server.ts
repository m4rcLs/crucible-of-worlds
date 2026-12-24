import { error, redirect } from '@sveltejs/kit';
import { remember, viewCookie } from '#lib/server/access.ts';
import * as lobbies from '#lib/server/lobbies.ts';

export const load = (e: any) => {
	const row = lobbies.byReadToken(e.params.token);
	if (!row) error(404, 'This link is no longer valid');
	remember(e, viewCookie(row.id), e.params.token);
	redirect(303, `/l/${row.id}/world`);
};
