import { error, type RequestHandler } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { t } from '#lib/i18n.ts';
import { body, member } from '#lib/server/access.ts';
import { seal, unseal } from '#lib/server/crypto.ts';
import { db } from '#lib/server/db.ts';
import { limit } from '#lib/server/limit.ts';
import { discordOf, postDiscord, publicOrigin } from '#lib/server/notify.ts';
import { seat as seats, webhook } from '#lib/server/schema.ts';
import { discordUser } from '#lib/shared.ts';

/** Enough to recognise the own ID. Whoever gets hold of a private link does not learn all of it. */
const tail = (id: string | null) => Response.json({ end: id?.slice(-4) ?? null });

export const GET: RequestHandler = (e) => tail(discordOf(member(e, e.params.id!).seat));

/** The player is mentioned in the channel of this world from now on. A first mention shows whether it works. */
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { seat, state } = member(e, id);
	limit('discord', seat, 5, 600);
	const user = discordUser(String((await body(e)).user ?? ''));
	if (!user) error(400, 'user');
	const hook = db.select().from(webhook).where(eq(webhook.lobby, id)).get();
	if (!hook) error(400, 'webhook');
	const works = await postDiscord(
		unseal(hook.address),
		state.name,
		[t('discord_mention_hello', { name: state.seats[seat].name }, state.lang)],
		`${publicOrigin()}/l/${id}`,
		{ users: [user], text: '' }
	).catch(() => false);
	if (!works) error(400, 'webhook');
	db.update(seats)
		.set({ discord: seal(user) })
		.where(eq(seats.id, seat))
		.run();
	return tail(user);
};
export const DELETE: RequestHandler = (e) => {
	const { seat } = member(e, e.params.id!);
	db.update(seats).set({ discord: null }).where(eq(seats.id, seat)).run();
	return tail(null);
};
