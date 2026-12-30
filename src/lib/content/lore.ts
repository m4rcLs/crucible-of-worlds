import { alive, find, hexesOf, type Game, type Ref, type Thingy } from '#lib/engine/index.ts';
import { known, t } from '#lib/i18n.ts';
import type { ChatLine, LogEntry } from '#lib/shared.ts';
import { sentence } from './chronicle.ts';
import { mood } from './hex.ts';
import { readable } from './mentions.ts';

/** Does an entry concern this thing? By reference where there is one, otherwise by name. */
export function concerns(e: LogEntry, ref: Ref, name: string): boolean {
	const r = e.data.ref as Ref | undefined;
	if (r?.t === ref.t && r.id === ref.id) return true;
	if ((e.data.hits as any[] | undefined)?.some((h) => h.t === ref.t && h.id === ref.id)) return true;
	return [
		e.data.name,
		e.data.race,
		e.data.city,
		e.data.other,
		e.data.who,
		e.data.army,
		e.data.artifact,
		e.data.a,
		e.data.d,
		e.data.foe,
		e.data.winner,
		e.data.parent,
		e.data.of
	].includes(name);
}
export const touches = (e: LogEntry, hex: number) =>
	e.data.hex === hex || (e.data.hexes as number[] | undefined)?.includes(hex) || false;

/** Facts about a thing as pairs of label and text. */
export function facts(s: Game, ref: Ref): [string, string][] {
	const x = find(s, ref);
	if (!x) return [];
	const out: [string, string][] = [];
	const add = (k: string, v: string | false | null | undefined) => v && out.push([t(k), v]);
	const seat = (id: string) => s.seats[id]?.name ?? '?';
	const names = (list: { name: string }[]) => list.map((y) => y.name).join(', ');
	const race = (id: string | null) => (id ? s.races[id]?.name : '');
	switch (ref.t) {
		case 'race': {
			add('kind', x.kind === 'custom' ? x.custom : t(`kind_${x.kind}`));
			add('parent', race(x.parent));
			add('old_heir', x.from);
			add('creators', x.creators.map(seat).join(', '));
			if (s.map) add('territory', t('hexes_n', { n: hexesOf(s, x.id).length }));
			add('cities', names(alive(s.cities).filter((c) => c.race === x.id)));
			add('orders', names(alive(s.orders).filter((o) => o.race === x.id)));
			add('armies', names(alive(s.armies).filter((m) => m.race === x.id)));
			for (const k of ['war', 'alliance'] as const)
				add(
					`relation_${k}`,
					Object.entries(x.relations)
						.filter(([, v]) => v === k)
						.map(([id]) => race(id))
						.join(', ')
				);
			break;
		}
		case 'city':
			add('race', race(x.race));
			add('founder', seat(x.by));
			add('citysize', x.level === 0 ? t('ruin') : s.settings.rules.citySize ? t(`size_${x.level}`) : '');
			add('buildings', x.buildings.map((b: any) => b.name || t(`building_${b.kind}`)).join(', '));
			break;
		case 'order':
			add('kind', t(`order_${x.kind}`));
			add('race', race(x.race));
			add('patron', seat(x.by));
			break;
		case 'army':
			add('race', race(x.race));
			add('home_city', s.cities[x.home]?.name);
			add('owner', seat(x.by));
			add('state', t(`army_${x.state}`));
			add('leader', x.leader && s.avatars[x.leader]?.name);
			break;
		case 'avatar':
			add('patron', seat(x.by));
			add('race', race(x.race));
			add('order', x.order && s.orders[x.order]?.name);
			add('form', x.form && t(`form_${x.form}`));
			add('calling', x.calling && t(`calling_${x.calling}`));
			if (s.settings.rules.avatars) {
				add('tier', t(`tier_${x.tier}`));
				add('level', String(x.level));
			}
			add('state', !x.alive && t('dead'));
			add('strength_list', x.strengths.map((q: any) => `${q.name} (${when(q.when)})`).join(', '));
			add('weakness_list', x.weaknesses.map((q: any) => `${q.name} (${when(q.when)})`).join(', '));
			add('marks', x.marks.map((m: any) => m.name).join(', '));
			add('artifacts', names(alive(s.artifacts).filter((y) => y.place.t === 'avatar' && y.place.id === x.id)));
			break;
		case 'artifact':
			add('kind', t(`artifact_${x.kind}`));
			add('creator', seat(x.by));
			add(
				'place',
				x.place.t === 'hex'
					? s.map && t('lies_on', { terrain: t(`terrain_${s.map.terrain[x.place.id]}`) })
					: find(s, x.place)?.name
			);
			if (s.settings.rules.avatars) add('artifact_bonus', `${x.bonus > 0 ? '+1' : '−1'} (${when(x.when)})`);
			break;
	}
	add('place', ref.t !== 'artifact' && x.where);
	if ('align' in x) add('alignment', mood(x.align));
	if (x.advances?.length) add('advances', names(x.advances));
	return out;
}
export const when = (c: any): string => (c.is ? `${t(`when_${c.on}`)} ${t(`${c.on}_${c.is}`)}` : t(`when_${c.on}`));
export const hexOf = (s: Game, ref: Ref): number | undefined => {
	const x = find(s, ref);
	if (!x || !s.map) return undefined;
	if (ref.t === 'artifact') return x.place.t === 'hex' ? x.place.id : hexOf(s, x.place);
	return x.hex ?? x.home;
};

export const KINDS: { t: Thingy; table: 'races' | 'cities' | 'avatars' | 'orders' | 'armies' | 'artifacts' }[] = [
	{ t: 'race', table: 'races' },
	{ t: 'city', table: 'cities' },
	{ t: 'avatar', table: 'avatars' },
	{ t: 'order', table: 'orders' },
	{ t: 'artifact', table: 'artifacts' },
	{ t: 'army', table: 'armies' }
];

export interface Story {
	seat: string | null;
	text: string;
	/** The question it answers, if the app asked one. */
	ask?: string;
}
/** The question in the reader's language, if there still is one. */
export const asked = (x: Story): string => (x.ask && t(x.ask) !== x.ask ? t(x.ask) : '');
/** Everything told about an entry: with the deed itself, or later. */
export const tales = (e: LogEntry, told: Map<number, Story[]>): Story[] => {
	const later = told.get(e.seq) ?? [];
	const text = e.data.story || said(e.data.say);
	const first = text && !later.some((x) => x.seat === e.seat);
	return first ? [{ seat: e.seat, text }, ...later] : later;
};
/** The reason of an NPC god, in the reader's language. */
const said = (say: unknown): string => (typeof say === 'string' && known(`npc_say_${say}`) ? t(`npc_say_${say}`) : '');
/** Later texts replace earlier ones for the same entry and author. */
export function stories(log: LogEntry[]): Map<number, Story[]> {
	const out = new Map<number, Story[]>();
	for (const e of log) {
		if (e.type !== 'story') continue;
		const before = out.get(e.data.of) ?? [];
		const list = before.filter((x) => x.seat !== e.seat);
		// Whoever rewrites an answer still answers the same question.
		const ask = e.data.ask ?? before.find((x) => x.seat === e.seat)?.ask;
		if (e.data.text) list.push({ seat: e.seat, text: e.data.text, ...(ask ? { ask } : {}) });
		out.set(e.data.of, list);
	}
	return out;
}

/** Chronicle and lore as one Markdown document. */
export function markdown(s: Game, log: LogEntry[], chat: ChatLine[]): string {
	const plain = (x: string) => x.replace(/([\\`*_[\]<>#|])/g, '\\$1');
	const out = [`# ${plain(s.name)}`, ''];
	const told = stories(log);
	let age = -1;
	let round = -1;
	for (const e of log) {
		if (e.type === 'story' || e.data.quiet || e.seq < s.startSeq) continue;
		if (e.age !== age) out.push('', `## ${t(`age_${(age = e.age)}`)}`);
		if (e.round !== round)
			out.push('', `### ${t('round_n', { n: (round = e.round) })} · ${t('year_n', { n: e.year })}`, '');
		if (e.type === 'round') continue;
		out.push(`- ${plain(sentence(e, s))}`);
		for (const x of tales(e, told))
			out.push(
				...(asked(x) ? [`  > *${plain(asked(x))}*`, '  >'] : []),
				...plain(readable(x.text, s))
					.split('\n')
					.map((l) => `  > ${l}`)
			);
		for (const c of chat)
			if (c.event === e.seq) out.push(`  - *${plain(s.seats[c.seat]?.name ?? '?')}: ${plain(readable(c.text, s))}*`);
	}
	out.push('', `## ${t('lore')}`);
	for (const k of KINDS) {
		const list = Object.values(s[k.table]) as any[];
		if (!list.length) continue;
		out.push('', `### ${t(`things_${k.t}`)}`);
		for (const x of list) {
			out.push(
				'',
				`#### ${plain(x.name)}${x.epithet ? `, ${plain(x.epithet)}` : ''}${x.gone ? ` (${t('gone')})` : ''}`,
				''
			);
			if (x.desc) out.push(plain(readable(x.desc, s)), '');
			for (const [a, b] of facts(s, { t: k.t, id: x.id })) out.push(`- **${a}:** ${plain(b)}`);
		}
	}
	if (s.palette.entries.length) {
		out.push('', `## ${t('phase_palette')}`, '');
		for (const e of s.palette.entries) out.push(`- **${t(`palette_${e.list}`)}:** ${plain(e.text)}`);
	}
	return out.join('\n') + '\n';
}
