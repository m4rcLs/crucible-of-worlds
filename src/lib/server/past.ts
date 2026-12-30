import { and, eq } from 'drizzle-orm';
import { text } from '#lib/engine/index.ts';
import { MAX_LINES, type OldLine } from '#lib/shared.ts';
import { db } from './db.ts';
import * as t from './schema.ts';

/** The time before: the old chronicle that a world carries along, and the links between both worlds. */

const whole = (v: unknown, max: number) => (Number.isInteger(v) ? Math.min(max, Math.max(0, v as number)) : 0);

/** Only plain text and small numbers get in, whatever the file says. */
export function readLines(list: unknown): OldLine[] {
	return (Array.isArray(list) ? list : []).slice(0, MAX_LINES).flatMap((x: any) => {
		const [en, de] = [text(x?.en, 600), text(x?.de, 600)];
		if (!en && !de) return [];
		const told = (Array.isArray(x.told) ? x.told : [])
			.slice(0, 8)
			.map((y: unknown) => text(y, 4000))
			.filter(Boolean);
		return [
			{
				a: whole(x.a, 2),
				r: whole(x.r, 100_000),
				y: whole(x.y, 1e9),
				en: en || de,
				de: de || en,
				...(told.length ? { told } : {})
			}
		];
	});
}
export function keep(lobby: string, lines: OldLine[], source: string | null, shared: boolean) {
	const body = JSON.stringify(lines);
	db.insert(t.past)
		.values({ lobby, source, shared, body })
		.onConflictDoUpdate({ target: t.past.lobby, set: { source, shared, body } })
		.run();
}
export const drop = (lobby: string) => db.delete(t.past).where(eq(t.past.lobby, lobby)).run();
export const linesOf = (lobby: string): OldLine[] =>
	JSON.parse(db.select({ body: t.past.body }).from(t.past).where(eq(t.past.lobby, lobby)).get()?.body ?? '[]');

/** The older world this one continues, if it still exists and is open to everyone here. */
export const older = (lobby: string): string | null => {
	const row = db
		.select({ source: t.past.source, shared: t.past.shared })
		.from(t.past)
		.where(eq(t.past.lobby, lobby))
		.get();
	return row?.shared ? row.source : null;
};
/** The worlds that continue this one and are open to its players. An address is an invitation as well. */
export const younger = (lobby: string): { id: string; name: string }[] =>
	db
		.select({ id: t.lobby.id, name: t.lobby.name })
		.from(t.past)
		.innerJoin(t.lobby, eq(t.lobby.id, t.past.lobby))
		.where(and(eq(t.past.source, lobby), eq(t.past.shared, true)))
		.all();
/** Worlds whose players may read this one as well. */
export const related = (lobby: string): string[] => {
	const old = older(lobby);
	return [...(old ? [old] : []), ...younger(lobby).map((x) => x.id)];
};
