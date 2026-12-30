import type { Whereabouts } from '#lib/engine/index.ts';
import { t, type Locale } from '#lib/i18n.ts';

/** Where something is, as part of a sentence. */
export function placed(p: Whereabouts | undefined, lang?: Locale): string {
	if (!p) return '';
	return p.name ? t(`place_${p.k}`, { name: p.name }, lang) : t(`place_${p.k}_${p.at ?? 'c'}`, {}, lang);
}
/**
 * The texts of an event of the Director: its title (t), its announcement (a), what it does in plain words (e),
 * and what the chronicle tells once it has happened (d).
 */
export function omenText(d: Record<string, any>, part: 't' | 'a' | 'e' | 'd', lang?: Locale): string {
	const hits = (d.hits ?? []).map((h: any) => t(`hit_${h.how}`, h, lang));
	const p = {
		...d,
		place: placed(d.place, lang),
		kind: d.kind ? t(`kind_${d.kind}`, {}, lang) : '',
		effects: hits.length ? `. ${hits.join(', ')}` : ''
	};
	return t(`omen_${d.key}_${part}`, p, lang);
}
/** What an event is aimed at, by name or by place. */
export const omenTarget = (d: Record<string, any>, lang?: Locale): string =>
	d.name || t('omen_target', { place: placed(d.place, lang) }, lang);

/** The mood of the world, from the Director's tension: 0 is calm, 1 uneasy, 2 tense. */
export const unrest = (tension: number): number => (tension >= 6 ? 2 : tension >= 3 ? 1 : 0);
export const MOODS: Record<string, 'good' | 'bad' | 'mixed'> = { '1': 'good', '-1': 'bad', '0': 'mixed' };
