/**
 * The new value, but with every part of the old one that has not changed.
 * Whoever compares by identity, such as the map, then sees only the real differences.
 */
export function keep<T>(old: unknown, now: T): T {
	if (Object.is(old, now)) return now;
	if (!old || !now || typeof old !== 'object' || typeof now !== 'object') return now;
	if (Array.isArray(old) !== Array.isArray(now)) return now;
	const [a, b] = [old as Record<string, unknown>, now as Record<string, unknown>];
	const keys = Object.keys(b);
	let same = keys.length === Object.keys(a).length;
	const out: any = Array.isArray(now) ? [] : {};
	for (const k of keys) {
		out[k] = keep(a[k], b[k]);
		same &&= Object.hasOwn(a, k) && Object.is(out[k], a[k]);
	}
	return same ? (old as T) : out;
}
