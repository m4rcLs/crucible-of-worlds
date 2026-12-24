import { locale } from '#lib/i18n.ts';

export const number = (n: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n);
/** Whole per cent, but a small share never looks like nothing. */
export const percent = (share: number) => {
	const f = new Intl.NumberFormat(locale(), { style: 'percent' });
	return share > 0 && share < 0.01 ? `<${f.format(0.01)}` : f.format(share);
};
