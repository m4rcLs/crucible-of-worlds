import { alive, leaning, livingAvatars, type Game } from '#lib/engine/index.ts';
import { t } from '#lib/i18n.ts';

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const mood = (n: number) => `${t(leaning(n))} (${signed(n)})`;

/** Everything about a hex in one line, for screen readers and hover. */
export function hexLine(s: Game, i: number, map = s.map): string {
	if (!map || i < 0) return '';
	const out = [t(`terrain_${map.terrain[i]}`), t(`climate_${map.climate[i]}`)];
	if (map.align[i]) out.push(mood(map.align[i]));
	const owner = map.owner[i];
	if (owner && s.races[owner]) out.push(s.races[owner].name);
	for (const c of alive(s.cities)) if (c.hex === i) out.push(`${t(c.level ? 'city' : 'ruin')}: ${c.name}`);
	for (const p of Object.values(map.places)) if (!p.region && p.hexes[0] === i) out.push(p.name);
	for (const m of alive(s.armies)) if (m.hex === i) out.push(`${t('army')}: ${m.name}`);
	for (const v of livingAvatars(s)) if (v.hex === i) out.push(`${t('avatar')}: ${v.name}`);
	return out.join(' · ');
}
export const coordinate = (map: { w: number }, i: number) => `${(i % map.w) + 1}/${Math.floor(i / map.w) + 1}`;
