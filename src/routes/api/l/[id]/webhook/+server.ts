import { error, type RequestHandler } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { t } from '#lib/i18n.ts';
import { body, host, member } from '#lib/server/access.ts';
import { seal } from '#lib/server/crypto.ts';
import { db } from '#lib/server/db.ts';
import { limit } from '#lib/server/limit.ts';
import { discordAddress, postDiscord, publicOrigin } from '#lib/server/notify.ts';
import { webhook } from '#lib/server/schema.ts';
import { DISCORD } from '#lib/shared.ts';

/** Players see that a webhook is active, but never its address. */
export const GET: RequestHandler = (e) => {
	member(e, e.params.id!);
	const w = db.select().from(webhook).where(eq(webhook.lobby, e.params.id!)).get();
	return Response.json({ active: !!w, events: w ? JSON.parse(w.events) : [] });
};
export const POST: RequestHandler = async (e) => {
	const id = e.params.id!;
	const { state } = host(e, id);
	limit('webhook', id, 10, 600);
	const b = await body(e);
	const events = JSON.stringify(DISCORD.filter((n) => b.events?.includes(n)));
	if (!b.address) {
		db.update(webhook).set({ events }).where(eq(webhook.lobby, id)).run();
		return Response.json({ ok: true });
	}
	const address = discordAddress(String(b.address).trim());
	if (!address) error(400, 'webhook');
	const works = await postDiscord(
		address,
		state.name,
		[t('discord_hello', {}, state.lang)],
		`${publicOrigin()}/l/${id}`
	).catch(() => false);
	if (!works) error(400, 'webhook');
	db.insert(webhook)
		.values({ lobby: id, address: seal(address), events })
		.onConflictDoUpdate({ target: webhook.lobby, set: { address: seal(address), events } })
		.run();
	return Response.json({ ok: true });
};
export const DELETE: RequestHandler = (e) => {
	host(e, e.params.id!);
	db.delete(webhook).where(eq(webhook.lobby, e.params.id!)).run();
	return Response.json({ ok: true });
};
