import type { LogEntry } from '#lib/shared.ts';

/** Stands in front of a number of power inside a text. "Say.svelte" draws the icon there. */
const MARK = '\uE000';
export const points = (n: unknown) => `${MARK}${n}`;

/** Text and amounts of power, in turns. */
export function split(text: string): (string | { n: string })[] {
	return text
		.split(/(\uE000-?[\d.,]*\d)/)
		.filter(Boolean)
		.map((x) => (x[0] === MARK ? { n: x.slice(1) } : x));
}
const mark = (o: Record<string, any>, keys: string[]) => {
	const out = { ...o };
	for (const k of keys) if (typeof o[k] === 'number') out[k] = points(o[k]);
	return out;
};
/** Parameters of a refusal. Only "too little power" speaks of power. */
export const refusal = (code: string, params: Record<string, any> = {}) =>
	/^(lockP|p)ower$/.test(code) ? mark(params, ['need', 'have']) : params;
/** A chronicle entry whose sentence shows the icon. */
export const entry = (e: LogEntry): LogEntry =>
	(e.type === 'pledge' && e.data.amount) || e.type === 'endTurn' || e.type === 'goal' || e.type === 'omenGive'
		? { ...e, data: mark(e.data, ['amount', 'power', 'n', 'rest']) as LogEntry['data'] }
		: e;
