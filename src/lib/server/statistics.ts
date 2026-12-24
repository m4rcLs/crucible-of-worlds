import { and, eq, ne } from 'drizzle-orm';
import { combine, noSums, type Numbers, type Tally } from '#lib/engine/tally.ts';
import { db } from './db.ts';
import * as lobbies from './lobbies.ts';
import { plus, total } from './numbers.ts';
import * as t from './schema.ts';

const FRESH = 10 * 60_000;
/** Raise this when the way of counting changes, so that every world is counted again. */
const VERSION = 1;
let last: Numbers | null = null;
let running: Promise<Numbers> | null = null;

/** Lets waiting requests through between two worlds. */
const breathe = () => new Promise((r) => setImmediate(r));

async function count(now: number): Promise<Numbers> {
	const worlds = db
		.select({ id: t.lobby.id })
		.from(t.lobby)
		.where(and(eq(t.lobby.practice, false), ne(t.lobby.status, 'waiting')))
		.all();
	for (const { id } of worlds) {
		const known = db.select({ seq: t.tally.seq, body: t.tally.body }).from(t.tally).where(eq(t.tally.lobby, id)).get();
		if (known && known.seq === lobbies.lastSeq(id) && JSON.parse(known.body).v === VERSION) continue;
		// It may have been deleted while others were counted.
		if (!lobbies.row(id)) continue;
		const { seq, tally } = lobbies.count(id);
		const body = JSON.stringify({ v: VERSION, tally });
		db.insert(t.tally)
			.values({ lobby: id, seq, body })
			.onConflictDoUpdate({ target: t.tally.lobby, set: { seq, body } })
			.run();
		await breathe();
	}
	const list = db
		.select({ body: t.tally.body, active: t.lobby.lastActivity })
		.from(t.tally)
		.innerJoin(t.lobby, eq(t.lobby.id, t.tally.lobby))
		.where(eq(t.lobby.practice, false))
		.all()
		.flatMap(({ body, active }) => {
			const { tally } = JSON.parse(body) as { tally: Tally | null };
			return tally ? [{ tally, active }] : [];
		});
	const sums = total(list.reduce((sum, x) => plus(sum, x.tally.sums), noSums()));
	return combine(list, sums, now);
}

/** The public numbers, counted at most every ten minutes however often someone looks. */
export async function numbers(now = Date.now()): Promise<Numbers> {
	if (last && now - last.at < FRESH) return last;
	running ??= count(now).finally(() => (running = null));
	return (last = await running);
}
