import { and, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import { backup, db } from './db.ts';
import { free, roomFor } from './files.ts';
import { sweepLimits } from './limit.ts';
import * as lobbies from './lobbies.ts';
import * as pictures from './pictures.ts';
import { wake } from './npc.ts';
import { deliver, postDiscord, publicOrigin } from './notify.ts';
import { unseal } from './crypto.ts';
import { t as text } from '#lib/i18n.ts';
import * as t from './schema.ts';

const DAY = 86_400_000;
let lastBackup = '';

function timers() {
	const due = db
		.select({ id: t.lobby.id })
		.from(t.lobby)
		.where(and(isNotNull(t.lobby.deadline), lt(t.lobby.deadline, Date.now())))
		.limit(50)
		.all();
	for (const { id } of due) {
		if (wake(id)) continue;
		const r = lobbies.run(id, null, { do: 'timeout' });
		if (!r.ok) db.update(t.lobby).set({ deadline: null }).where(eq(t.lobby.id, id)).run();
	}
}

/** Deletes after 12 months without activity, with 30 days' notice; never started lobbies after 30 days (D-30). */
export async function retention(now = Date.now()) {
	const early = ['waiting', 'palette', 'races', 'lands', 'map'];
	for (const l of db
		.select()
		.from(t.lobby)
		.where(lt(t.lobby.lastActivity, now - 30 * DAY))
		.all())
		if (early.includes(l.status)) lobbies.remove(l.id);
	const old = db
		.select()
		.from(t.lobby)
		.where(and(lt(t.lobby.lastActivity, now - 335 * DAY), isNull(t.lobby.warnedAt)))
		.all();
	for (const l of old) {
		db.update(t.lobby).set({ warnedAt: now }).where(eq(t.lobby.id, l.id)).run();
		const seats = db.select().from(t.seat).where(eq(t.seat.lobby, l.id)).all();
		await deliver(
			l.id,
			seats.map((s) => ({ seat: s.id, kind: 'end', key: 'push_end', params: { world: l.name } }))
		).catch(() => {});
		const hook = db.select().from(t.webhook).where(eq(t.webhook.lobby, l.id)).get();
		if (hook)
			await postDiscord(
				unseal(hook.address),
				l.name,
				[text('push_end', { world: l.name }, l.language as 'en')],
				`${publicOrigin()}/l/${l.id}`
			).catch(() => {});
	}
	for (const l of db
		.select()
		.from(t.lobby)
		.where(lt(t.lobby.warnedAt, now - 30 * DAY))
		.all())
		lobbies.remove(l.id);
	db.delete(t.report)
		.where(lt(t.report.at, now - 365 * DAY))
		.run();
}

async function hourly() {
	lobbies.sweep();
	sweepLimits();
	const now = new Date();
	const day = now.toISOString().slice(0, 10);
	if (now.getHours() >= 3 && lastBackup !== day) {
		lastBackup = day;
		await retention();
		await backup();
		pictures.sweep();
		console.log(JSON.stringify({ at: now.toISOString(), msg: 'backup written' }));
		if (!roomFor(0))
			console.error(
				JSON.stringify({ at: now.toISOString(), msg: 'disk nearly full', freeMb: Math.round(free() / 1e6) })
			);
	}
}

export function startJobs() {
	const shared = globalThis as { __cowJobs?: boolean };
	if (shared.__cowJobs) return;
	shared.__cowJobs = true;
	const safe = (fn: () => unknown) => async () => {
		try {
			await fn();
		} catch (e) {
			console.error('job', e);
		}
	};
	setInterval(safe(timers), 60_000).unref();
	setInterval(safe(hourly), 15 * 60_000).unref();
	process.on('sveltekit:shutdown', () => lobbies.closeAll());
}
