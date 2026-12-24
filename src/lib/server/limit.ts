import { error } from '@sveltejs/kit';

const buckets = new Map<string, { left: number; at: number; max: number; per: number }>();

/** Allows `max` calls per `seconds`, refilled evenly. Addresses live only here, in memory. */
export function limit(what: string, who: string, max: number, seconds: number) {
	const now = Date.now();
	const key = `${what}:${who}`;
	const b = buckets.get(key) ?? { left: max, at: now, max, per: seconds * 1000 };
	b.left = Math.min(max, b.left + ((now - b.at) / b.per) * max);
	b.at = now;
	buckets.set(key, b);
	if (b.left < 1) error(429, 'Too many requests');
	b.left -= 1;
}
export function sweepLimits() {
	const now = Date.now();
	for (const [k, b] of buckets) if (now - b.at > b.per * 2) buckets.delete(k);
}
