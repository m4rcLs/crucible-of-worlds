import { m } from './paraglide/messages.js';
import { getLocale } from './paraglide/runtime.js';

export type Locale = 'en' | 'de';
const all = m as unknown as Record<string, ((p?: any, o?: { locale?: Locale }) => string) | undefined>;

/** Message by key, for keys that are put together at run time. */
export function t(key: string, params: Record<string, any> = {}, locale?: Locale): string {
	// "1 hex" instead of "1 hexes": a key with _one is used for the number one.
	const one = (params.n === 1 || params.min === 1) && all[`${key}_one`];
	const f = one || all[key];
	return f ? f(params, { locale: locale ?? (getLocale() as Locale) }) : key;
}
export const known = (key: string) => key in all;
export const locale = () => getLocale() as Locale;
