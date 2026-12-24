import { t, type Locale } from '#lib/i18n.ts';

/** Texts of the gods and objectives (docs/table-rules.md). */
export const godName = (age: number, god: number, lang?: Locale) => t(`god_${age}_${god}`, {}, lang);
export const godTitle = (age: number, god: number, lang?: Locale) => t(`god_${age}_${god}_t`, {}, lang);
/** Elemental, moral or conceptual. */
export const godKind = (age: number, god: number) => {
	const [a, b] = age === 0 ? [4, 7] : [3, 6];
	return t(`god_cat_${god < a ? 0 : god < b ? 1 : 2}`);
};
export const goalName = (age: number, card: string, lang?: Locale) => t(`goal_${age}_${card}`, {}, lang);
