import { eq } from 'drizzle-orm';
import { noSums, sums, type Sums } from '#lib/engine/tally.ts';
import { db } from './db.ts';
import * as t from './schema.ts';

/** Sums of deleted worlds, and the highest sums ever shown. */
interface Kept {
	gone: Sums;
	top: Sums;
}
const KEY = 'sums';

const merge = (a: Sums, b: Partial<Sums>, f: (x: number, y: number) => number) =>
	Object.fromEntries(sums.map((k) => [k, f(a[k] ?? 0, b[k] ?? 0)])) as Sums;
export const plus = (a: Sums, b: Partial<Sums>) => merge(a, b, (x, y) => x + y);

function read(): Kept {
	const row = db.select().from(t.meta).where(eq(t.meta.key, KEY)).get();
	const kept = row ? (JSON.parse(row.value) as Partial<Kept>) : {};
	return { gone: { ...noSums(), ...kept.gone }, top: { ...noSums(), ...kept.top } };
}
function write(kept: Kept) {
	const value = JSON.stringify(kept);
	db.insert(t.meta).values({ key: KEY, value }).onConflictDoUpdate({ target: t.meta.key, set: { value } }).run();
}

/** Keeps the sums of a world that is about to be deleted. */
export function bury(world: Sums | undefined) {
	if (!world) return;
	const kept = read();
	write({ ...kept, gone: plus(kept.gone, world) });
}

/** Deleted and existing worlds together. Taking back a round never lowers a sum that was already shown. */
export function total(now: Sums): Sums {
	const kept = read();
	const top = merge(kept.top, plus(kept.gone, now), Math.max);
	if (sums.some((k) => top[k] !== kept.top[k])) write({ ...kept, top });
	return top;
}
