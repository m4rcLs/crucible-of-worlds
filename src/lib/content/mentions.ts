import { find, type Game, type Ref, type Thingy } from '#lib/engine/index.ts';

/**
 * Links inside texts of players. In a text field they read "@Aerindi", in the world they are kept as
 * "@[race:r1|Aerindi]", so that they still lead to the right place after a new name. The name inside is
 * only used when the thing no longer exists, for example because its creation was taken back.
 */
export type Target = { t: Thingy | 'place' | 'river'; id: string; name: string; gone: boolean };

const TABLES = {
	race: 'races',
	city: 'cities',
	avatar: 'avatars',
	order: 'orders',
	artifact: 'artifacts',
	army: 'armies'
} as const;
const TOKEN = /@\[(race|city|avatar|order|artifact|army|place|river):([a-z]\d+)\|([^\]|\n]{1,80})\]/g;
const number = (id: string) => Number(id.slice(1));

/** Everything with a name that a text can speak of, newest first. */
export function targets(s: Game): Target[] {
	const out: Target[] = [];
	for (const [t, table] of Object.entries(TABLES))
		for (const x of Object.values(s[table]) as { id: string; name: string; gone?: boolean }[])
			out.push({ t: t as Thingy, id: x.id, name: x.name, gone: !!x.gone });
	for (const p of Object.values(s.map?.places ?? {})) out.push({ t: 'place', id: p.id, name: p.name, gone: false });
	for (const r of Object.values(s.map?.rivers ?? {}))
		if (r.name) out.push({ t: 'river', id: r.id, name: r.name, gone: false });
	return out.sort((a, b) => number(b.id) - number(a.id));
}

/** The "@…" in front of the cursor that is still being written. */
export function writing(text: string, caret: number): { from: number; query: string } | null {
	const m = text.slice(0, caret).match(/(?:^|[^\p{L}\p{N}])@([^@\n[]{0,40})$/u);
	return m ? { from: caret - m[1].length - 1, query: m[1] } : null;
}
/**
 * What fits what was written after the "@": names that begin with it, then names with a word that does.
 * Among equals the shortest comes first: "Aerindi" before "Aerindi – Cult of Ann". Without a letter, the newest does.
 */
export function suggest(s: Game, query: string, most = 6): Target[] {
	const q = query.toLowerCase();
	const rank = (x: Target) => {
		const n = x.name.toLowerCase();
		const at = n.startsWith(q) ? 0 : n.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(q)) ? 1 : 9;
		return at + (x.gone ? 0.5 : 0);
	};
	return targets(s)
		.map((x) => ({ x, r: rank(x) }))
		.filter((y) => y.r < 9)
		.sort((a, b) => a.r - b.r || (q ? a.x.name.length - b.x.name.length : 0))
		.slice(0, most)
		.map((y) => y.x);
}

const nameNow = (s: Game, t: string, id: string): string | undefined => {
	if (t === 'place') return s.map?.places[id]?.name;
	if (t === 'river') return s.map?.rivers[id]?.name || undefined;
	return find(s, { t: t as Thingy, id })?.name;
};
export type Chosen = Map<string, string>;

/** For the text field: the text with "@Name", and which thing each of these names means. */
export function open(text: string, s: Game): { shown: string; chosen: Chosen } {
	const chosen: Chosen = new Map();
	const shown = text.replace(TOKEN, (_, t, id, old) => {
		const now = nameNow(s, t, id);
		if (now) chosen.set(now, `${t}:${id}`);
		return now ? `@${now}` : old;
	});
	return { shown, chosen };
}
/** From the text field: every "@Name" that means something becomes a link. */
export function close(shown: string, s: Game, chosen: Chosen = new Map()): string {
	if (!shown.includes('@')) return shown;
	const list = targets(s)
		.filter((x) => x.name && !/[\]|\n]/.test(x.name))
		.sort(
			(a, b) =>
				b.name.length - a.name.length ||
				Number(chosen.get(b.name) === `${b.t}:${b.id}`) - Number(chosen.get(a.name) === `${a.t}:${a.id}`) ||
				Number(a.gone) - Number(b.gone)
		);
	let out = '';
	for (let i = 0; i < shown.length;) {
		const free = shown[i] === '@' && !/[\p{L}\p{N}]/u.test(shown[i - 1] ?? '');
		// A chosen name may get an ending, such as "@Aerindis". One that was only typed has to be complete.
		const hit = free
			? list.find(
					(x) =>
						shown.startsWith(x.name, i + 1) &&
						(chosen.has(x.name) || !/[\p{L}\p{N}]/u.test(shown[i + 1 + x.name.length] ?? ''))
				)
			: undefined;
		if (hit) {
			out += `@[${hit.t}:${hit.id}|${hit.name}]`;
			i += hit.name.length + 1;
		} else out += shown[i++];
	}
	return out;
}

export type Part = string | { t: Target['t']; id: string; name: string; hex?: number };
/** A text in pieces: plain text and links with today's names. */
export function parts(text: string, s: Game): Part[] {
	const out: Part[] = [];
	let at = 0;
	for (const m of text.matchAll(TOKEN)) {
		if (m.index > at) out.push(text.slice(at, m.index));
		at = m.index + m[0].length;
		const [, t, id, old] = m;
		const name = nameNow(s, t, id);
		if (!name) out.push(old);
		else {
			const hex = t === 'place' ? s.map!.places[id].hexes[0] : t === 'river' ? s.map!.rivers[id].hexes[0] : undefined;
			out.push({ t: t as Target['t'], id, name, ...(hex === undefined ? {} : { hex }) });
		}
	}
	if (at < text.length) out.push(text.slice(at));
	return out;
}
/** The text as it reads, without links. */
export const readable = (text: string, s: Game): string =>
	parts(text, s)
		.map((x) => (typeof x === 'string' ? x : x.name))
		.join('');
export const speaksOf = (text: string, ref: Ref): boolean => text.includes(`@[${ref.t}:${ref.id}|`);
