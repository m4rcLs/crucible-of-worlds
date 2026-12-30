import type { GameEvent } from './types.ts';

type Line = Omit<GameEvent, 'p'>;

/**
 * Companion worlds can correct an entry afterwards. The entry stays in the history as it was, and a later event says
 * what is different. Keeps every entry in its place; those that were taken out are marked as removed.
 */
export function mend<T extends Line>(log: T[], gone?: Set<number>): T[] {
	const fixes = log.filter((e) => e.type === 'fix' && !gone?.has(e.seq));
	if (!fixes.length) return log;
	const at = new Map(log.map((e, i) => [e.seq, i]));
	const out = log.slice();
	for (const { seq, data } of fixes) {
		const i = at.get(data.of);
		if (i === undefined) continue;
		const e = out[i];
		out[i] = { ...e, ...(data.seat ? { seat: data.seat } : {}), data: { ...e.data, ...data.set } };
		if (!data.names) continue;
		const [old, now] = data.names;
		for (let j = i; j < out.length && out[j].seq < seq; j++) {
			const d = out[j].data;
			if (out[j].type === 'fix' || !Object.values(d).includes(old)) continue;
			const next = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === old ? now : v]));
			out[j] = { ...out[j], data: next };
		}
	}
	return out;
}
/** The same as readers see it. */
export const mended = (log: Line[]): Line[] => {
	const out = mend(log);
	return out === log ? log : out.filter((e) => e.type !== 'fix' && !e.data.removed);
};
