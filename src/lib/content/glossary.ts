import { known, locale, t, type Locale } from '#lib/i18n.ts';
import type { CostKey } from '#lib/engine/settings.ts';

/** Every term has a title, a short and a long explanation in both languages: g_<id>_t, g_<id>_s, g_<id>_l. */
export const terms: {
	id: string;
	group: 'basics' | 'powers' | 'world' | 'conflict' | 'together';
	costs?: CostKey[];
}[] = [
	{ id: 'round', group: 'basics' },
	{ id: 'turn', group: 'basics' },
	{ id: 'age', group: 'basics' },
	{ id: 'year', group: 'basics' },
	{ id: 'power', group: 'basics' },
	{ id: 'lowbonus', group: 'basics' },
	{ id: 'initiative', group: 'basics' },
	{ id: 'pending', group: 'basics' },
	{ id: 'chronicle', group: 'basics' },
	{ id: 'shapeLand', group: 'powers', costs: ['shapeLand'] },
	{ id: 'shapeClimate', group: 'powers', costs: ['shapeClimate'] },
	{ id: 'purify', group: 'powers', costs: ['purifyRace', 'purifyCity', 'purifyLand'] },
	{ id: 'corrupt', group: 'powers', costs: ['corruptRace', 'corruptCity', 'corruptLand'] },
	{ id: 'createRace', group: 'powers', costs: ['createRace'] },
	{ id: 'createSubrace', group: 'powers', costs: ['createSubrace'] },
	{ id: 'commandRace', group: 'powers', costs: ['commandRace'] },
	{ id: 'commandCity', group: 'powers', costs: ['commandCity'] },
	{ id: 'advance', group: 'powers', costs: ['advanceRace', 'advanceCity'] },
	{ id: 'createOrder', group: 'powers', costs: ['createOrder'] },
	{ id: 'commandOrder', group: 'powers', costs: ['commandOrder'] },
	{ id: 'createAvatar', group: 'powers', costs: ['createAvatar'] },
	{ id: 'commandAvatar', group: 'powers', costs: ['commandAvatar'] },
	{ id: 'resurrect', group: 'powers', costs: ['resurrect'] },
	{ id: 'event', group: 'powers', costs: ['event'] },
	{ id: 'catastrophe', group: 'powers', costs: ['catastrophe'] },
	{ id: 'hex', group: 'world' },
	{ id: 'terrain', group: 'world' },
	{ id: 'climate', group: 'world' },
	{ id: 'alignment', group: 'world' },
	{ id: 'territory', group: 'world' },
	{ id: 'race', group: 'world' },
	{ id: 'city', group: 'world' },
	{ id: 'citysize', group: 'world' },
	{ id: 'order', group: 'world' },
	{ id: 'avatar', group: 'world' },
	{ id: 'level', group: 'world' },
	{ id: 'deeds', group: 'world' },
	{ id: 'artifact', group: 'world' },
	{ id: 'presence', group: 'world' },
	{ id: 'army', group: 'conflict' },
	{ id: 'attack', group: 'conflict' },
	{ id: 'battle', group: 'conflict' },
	{ id: 'orders', group: 'conflict' },
	{ id: 'bonus', group: 'conflict' },
	{ id: 'scattered', group: 'conflict' },
	{ id: 'tired', group: 'conflict' },
	{ id: 'duel', group: 'conflict' },
	{ id: 'companion', group: 'together' },
	{ id: 'palette', group: 'together' },
	{ id: 'racelist', group: 'together' },
	{ id: 'gm', group: 'together' },
	{ id: 'host', group: 'together' },
	{ id: 'npc', group: 'together' },
	{ id: 'director', group: 'together' },
	{ id: 'omen', group: 'together' },
	{ id: 'legacy', group: 'together' },
	{ id: 'vote', group: 'together' },
	{ id: 'objection', group: 'together' },
	{ id: 'rollback', group: 'together' },
	{ id: 'pledge', group: 'together' },
	{ id: 'optional', group: 'together' },
	{ id: 'gods', group: 'together' },
	{ id: 'goals', group: 'together' },
	{ id: 'prophecy', group: 'together' }
];
export const groups = ['basics', 'powers', 'world', 'conflict', 'together'] as const;
const byId = new Set(terms.map((x) => x.id));
export const isTerm = (id: string) => byId.has(id);

const index = new Map<Locale, { test: RegExp; id: Map<string, string> }>();
/** Words that lead to a term, including plural and case forms: g_<id>_w. */
function words(lang: Locale) {
	let x = index.get(lang);
	if (!x) {
		const id = new Map<string, string>();
		for (const term of terms) {
			const key = `g_${term.id}_w`;
			if (known(key))
				for (const w of t(key, {}, lang).split(',')) if (w.trim()) id.set(w.trim().toLowerCase(), term.id);
		}
		const list = [...id.keys()]
			.sort((a, b) => b.length - a.length)
			.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
		index.set(lang, (x = { id, test: new RegExp(`(?<![\\p{L}-])(${list.join('|')})(?![\\p{L}-])`, 'giu') }));
	}
	return x;
}

/** Splits a text at the first mention of every term, so that it can be linked. */
export function linkTerms(text: string, skip = ''): (string | { text: string; id: string })[] {
	const { test, id } = words(locale());
	const out: (string | { text: string; id: string })[] = [];
	const seen = new Set([skip]);
	let from = 0;
	for (const m of text.matchAll(test)) {
		const term = id.get(m[0].toLowerCase())!;
		if (seen.has(term)) continue;
		seen.add(term);
		if (m.index > from) out.push(text.slice(from, m.index));
		out.push({ text: m[0], id: term });
		from = m.index + m[0].length;
	}
	if (from < text.length) out.push(text.slice(from));
	return out;
}
