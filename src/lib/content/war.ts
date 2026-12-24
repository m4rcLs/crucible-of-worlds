import type { Field, Ground, HeroLine, Line, Side, Troop, Troops, Unit } from '#lib/engine/field.ts';
import { t } from '#lib/i18n.ts';

export const troopName = (x: Troop) => t(`troop_${x}`);
export const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
export const troopList = (x: Troops) =>
	Object.entries(x)
		.filter(([, n]) => n)
		.map(([k, n]) => `${n} ${troopName(k as Troop)}`)
		.join(', ');

type Names = Record<string, string>;
const several = (names: Names, armies: string[], army: string) => (armies.length > 1 ? `${names[army]}: ` : '');
/** Name of a unit, with its army if there is more than one on that side. */
export function unitName(f: Field, u: Pick<Unit, 'side' | 'army' | 'type'>, names: Names): string {
	const armies = [...new Set(f.units.filter((x) => x.side === u.side).map((x) => x.army))];
	return several(names, armies, u.army) + capital(troopName(u.type));
}

/** What the place means for this battle, in words. */
export function groundWords(g: Ground): string[] {
	const out: string[] = [];
	if (g.rough) out.push('rough');
	if (g.uphill) out.push('uphill');
	if (g.wall) out.push('wall');
	if (g.cover) out.push('cover');
	if (g.dim) out.push('dim');
	return out.map((x) => t(`ground_${x}`));
}

const level = (n: number, steps: number[]) => steps.filter((x) => n >= x).length;
/** An estimate in words: own losses, losses of the enemy, danger of breaking. */
export const guessWords = (e: { lost: number; hits: number; broken: number }): string =>
	[
		t(`est_lost_${level(e.lost, [0.04, 0.15, 0.32])}`),
		t(`est_hits_${level(e.hits, [0.3, 1.5, 3.2])}`),
		...(e.broken >= 0.2 ? [t(e.broken >= 0.5 ? 'est_breaks' : 'est_wavers')] : [])
	].join(' ');

export interface Told {
	side: Side;
	who: string;
	text: string;
	dice: string;
	lost: number;
	end: string;
}
/** One sentence for each unit about what it did and what became of it. */
export function tellUnit(f: Field, l: Line, names: Names): Told {
	const at = l.at ? unitName(f, { ...l.at, side: l.side === 'a' ? 'd' : 'a' }, names) : '';
	const friend = l.at ? unitName(f, { ...l.at, side: l.side }, names) : '';
	const key = l.do === 'hold' && l.rolled && at ? 'rep_met' : `rep_${l.do}`;
	return {
		side: l.side,
		who: unitName(f, l, names),
		text: [
			t(key, { at: l.do === 'guard' ? friend : at }),
			...(l.note ? [t(`rep_note_${l.note}`)] : []),
			...(l.end !== 'ready' && !(l.end === 'left' && l.do === 'withdraw') ? [t(`rep_end_${l.end}`)] : [])
		].join(' '),
		dice: l.rolled ? `${t('rep_dice', { n: l.rolled })}, ${t('rep_hits', { n: l.hits })}` : '',
		lost: l.lost,
		end: l.end
	};
}
export function tellHero(f: Field, h: HeroLine, names: Names): string {
	if (h.do === 'strike')
		return t('rep_hero_strike', {
			name: h.hero,
			at: typeof h.at === 'string' ? h.at : unitName(f, { ...h.at, side: h.side === 'a' ? 'd' : 'a' }, names),
			n: h.hits ?? 0
		});
	const [won, lost] = h.won ? [h.hero, h.at] : [h.at, h.hero];
	return t((h.margin ?? 0) >= 3 ? 'rep_hero_duel' : 'rep_hero_duelClose', { won, lost });
}
