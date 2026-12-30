import type { Lang } from '#lib/engine/types.ts';
import block from './blocklist.json' with { type: 'json' };
import { DE, EN } from './words.ts';

export interface Style {
	id: string;
	group: 'europe' | 'middle' | 'asia' | 'americas' | 'fantasy';
	name: Record<Lang, string>;
	about: Record<Lang, string>;
	person: { begin: string; f: string; m: string };
	place: { begin: string; end: string };
	/** Without beginnings of their own, peoples are built from those of places. */
	people: { begin?: string; end: string };
	/** Family names that come before the given name. */
	family?: string;
}

const files = import.meta.glob<Style>('./styles/*.json', { eager: true, import: 'default' });
const ORDER =
	'english celtic norse german french italian spanish greek slavic arabic egyptian westafrican indian japanese chinese polynesian mesoamerican elven dwarven orcish draconic fey ancient eerie'.split(
		' '
	);
export const styles: Style[] = Object.values(files).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
const byId = new Map(styles.map((s) => [s.id, s]));
export const styleOf = (id: string): Style | undefined => byId.get(id);

export type NameKind =
	| 'person'
	| 'place'
	| 'people'
	| 'sea'
	| 'mountains'
	| 'forest'
	| 'desert'
	| 'river'
	| 'land'
	| 'order'
	| 'army'
	| 'artifact'
	| 'world'
	| 'disaster'
	| 'wonder'
	| 'building'
	| 'epithet'
	| 'advance'
	| 'war'
	| 'ships';

export interface Wish {
	kind: NameKind;
	/** Style, or "mixed" for a different one each time. */
	style: string;
	lang: Lang;
	gender?: 'f' | 'm' | 'any';
	/** Existing names of the race, used in patterns such as "Wardens of ...". */
	place?: string;
	person?: string;
	/** Names that are already taken. */
	used?: Iterable<string>;
}

type Rnd = () => number;
const lists = new Map<string, string[]>();
const words = (s: string) => lists.get(s) ?? lists.set(s, s.split(' ').filter(Boolean)).get(s)!;
const pick = <T>(list: readonly T[], r: Rnd): T => list[Math.floor(r() * list.length)];

const rot = (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
const parts = block.part.map(rot);
const whole = new Set(block.word.map(rot));
export function decent(name: string): boolean {
	const n = name.toLowerCase();
	const flat = n.replace(/[^a-zäöüß]/g, '');
	return !parts.some((p) => flat.includes(p)) && !n.split(/[^a-zäöüß]+/).some((x) => whole.has(x));
}

const VOWEL = /[aeiouyáàâäéèêëíìîïóòôöúùûü]/i;
/** Joins two parts so that they can be spoken. */
export function join(a: string, b: string): string {
	if (b.startsWith('-')) return a + b;
	const last = a.at(-1)!.toLowerCase();
	const first = b[0].toLowerCase();
	// The same letter twice, or two clashing vowels: one of them goes.
	if (last === first && (VOWEL.test(last) || a.at(-2)?.toLowerCase() === last)) return a + b.slice(1);
	if (VOWEL.test(last) && VOWEL.test(first) && (a.length > 3 || VOWEL.test(a.at(-2) ?? ''))) return a.slice(0, -1) + b;
	return a + b;
}
const smooth = (s: string) => s.replace(/(.)\1\1+/gi, '$1$1');
/** Letter sequences that are hard to read are rejected. */
export function readable(s: string): boolean {
	return (
		!/[bcdfghjklmnpqrstvwxz]{6}/i.test(s.replace(/sch|ch|sh|th|ck|ng|gh|kh|rh|zh|ph|dh/gi, 'x')) &&
		!/[aeiou]{4}/i.test(s)
	);
}

function base(kind: 'person' | 'place' | 'people', s: Style, r: Rnd, gender: Wish['gender']): string {
	if (kind === 'person') {
		const g = gender === 'f' || gender === 'm' ? gender : r() < 0.5 ? 'f' : 'm';
		const given = join(pick(words(s.person.begin), r), pick(words(s.person[g]), r));
		return s.family ? `${pick(words(s.family), r)} ${given}` : given;
	}
	if (kind === 'place')
		return join(pick(words(s.place.begin), r), pick(words(s.place.end), r)).replace('Fire-fly', 'Firefly');
	return join(
		pick(words(s.people.begin ?? s.place.begin), r).replace('Fire-fly', 'Firefly'),
		pick(words(s.people.end), r)
	);
}
function simple(kind: 'person' | 'place' | 'people', s: Style, r: Rnd, gender: Wish['gender']): string {
	let n = '';
	for (let i = 0; i < 12; i++) {
		n = smooth(base(kind, s, r, gender)).replace(/-(\p{L})/gu, (_, c) => '-' + c.toUpperCase());
		if (readable(n) && n.length >= 3 && n.length <= 18 && decent(n)) return n;
	}
	return n;
}

const ENDING = { m: 'Der', f: 'Die', n: 'Das' } as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function described(w: Wish, s: Style, r: Rnd): string {
	const place = () => (w.place && r() < 0.6 ? w.place : simple('place', s, r, 'any'));
	const person = () => (w.person && r() < 0.6 ? w.person : simple('person', s, r, w.gender).split(' ').at(-1)!);
	const pattern = (list: readonly string[]) => pick(list, r).replace('{}', place());
	if (w.lang === 'en') {
		const fill = (p: string) =>
			p.replace(/\{(\w+)\}/g, (_, k: string) =>
				k === 'place' ? place() : k === 'person' ? person() : pick(EN[k as 'group'], r)
			);
		if (w.kind === 'order') return fill(pick(EN.ordered, r));
		if (w.kind === 'army' || w.kind === 'artifact') return fill(pick(EN[w.kind], r));
		return pattern(EN[w.kind as 'sea']);
	}
	const noun = (k: 'guild' | 'host' | 'thing') => pick(DE[k], r).split(':') as ['m' | 'f' | 'n', string];
	const fill = (p: string) =>
		p.replace(/\{([\w:]+)\}/g, (_, k: string) => {
			if (k === 'place') return place();
			if (k === 'persons') {
				const n = person();
				return /[sxzß]$/.test(n) ? `${n}’` : `${n}s`;
			}
			if (k === 'adj:p') return cap(pick(DE.adjective, r)) + 'en';
			if (k.startsWith('adj:')) {
				const [g, x] = noun(k.slice(4) as 'guild');
				return `${ENDING[g]} ${cap(pick(DE.adjective, r))}e ${x}`;
			}
			if (k === 'guild' || k === 'host' || k === 'thing') return noun(k)[1];
			return pick(DE[k as 'group'], r);
		});
	if (w.kind === 'order') return fill(pick(DE.ordered, r));
	if (w.kind === 'army' || w.kind === 'artifact') return fill(pick(DE[w.kind], r));
	if (w.kind === 'epithet')
		return pick(
			r() < 0.15
				? DE.epithet
				: (w.gender === 'any' || !w.gender ? r() < 0.5 : w.gender === 'f')
					? DE.epithetF
					: DE.epithetM,
			r
		);
	return pattern(DE[w.kind as 'sea']);
}

export function one(w: Wish, r: Rnd = Math.random): string {
	const s = byId.get(w.style) ?? pick(styles, r);
	if (w.kind === 'person' || w.kind === 'place' || w.kind === 'people') return simple(w.kind, s, r, w.gender);
	return described(w, s, r);
}

/** One name for something nobody has named, whatever the style allows. */
export const invent =
	(r: Rnd) =>
	(kind: NameKind, style: string, lang: Lang, used: string[]): string =>
		suggest({ kind, style, lang, used }, 1, r)[0] ?? suggest({ kind, style: 'mixed', lang, used }, 1, r)[0] ?? '?';

/** Clearly different suggestions that are not used yet. */
export function suggest(w: Wish, n = 3, r: Rnd = Math.random): string[] {
	const used = new Set([...(w.used ?? [])].map((x) => x.toLowerCase()));
	const out: string[] = [];
	const start = (x: string) =>
		x
			.toLowerCase()
			.replace(/^(the|der|die|das) /, '')
			.slice(0, 2);
	for (let i = 0; i < 80 && out.length < n; i++) {
		const x = one(w, r);
		if (x.length > 58 || used.has(x.toLowerCase()) || out.includes(x) || !decent(x)) continue;
		if (i < 40 && out.some((o) => start(o) === start(x))) continue;
		out.push(x);
	}
	return out;
}
