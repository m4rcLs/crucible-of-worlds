import { newGame, type Game, type GameEvent } from '#lib/engine/index.ts';
import { t } from '#lib/i18n.ts';
import { MAX_LINES, type LogEntry, type OldLine } from '#lib/shared.ts';
import { sentence } from './chronicle.ts';
import { stories } from './lore.ts';
import { readable } from './mentions.ts';

const CULT = /( – (?:Kult von|Cult of) )(.+)$/;
/** Names that players have used before, by seat. */
export type Former = Record<string, string[]>;
/** Every name a seat ever had, from the complete history. */
export function formerNames(events: GameEvent[]): Former {
	const out: Former = {};
	for (const e of events)
		for (const [path, value] of e.p) {
			const [, seat, field] = path.match(/^seats\.(\w+)(?:\.(\w+))?$/) ?? [];
			const name = !seat
				? null
				: !field
					? (value as { name?: string } | undefined)?.name
					: field === 'name'
						? value
						: null;
			if (typeof name === 'string') (out[seat] ??= []).push(name);
		}
	return out;
}

/** What an old world gives to the one that begins a thousand years later. */
export interface Legacy {
	name: string;
	map: unknown;
	things: Record<string, unknown>[];
	lines: OldLine[];
}

/** Matters of the table are no part of the legend. */
const TABLE =
	/^(join|leave|kick|takeOver|npc|host|gm|setting|vote\w*|undo|palette\w*|ageWish|pledge|endTurn|worldName|end|reopen|deal|gods|goals?|goalNew|round|phase|story|declare|hurry|fail|legacy)$/;

/**
 * The players of the old world stay behind. In the legend its gods are called after their symbols: Sun, Moon, Flame.
 * NPC gods keep the names that the app gave them.
 */
function veil(s: Game, log: LogEntry[], lang: 'en' | 'de', former: Former) {
	const used = new Map<string, number>();
	const names = new Map<string, string>();
	const seats: Game['seats'] = {};
	for (const p of Object.values(s.seats)) {
		const base = t(`symbol_${p.symbol}`, {}, lang);
		const n = (used.get(base) ?? 0) + (p.npc ? 0 : 1);
		if (!p.npc) used.set(base, n);
		const name = p.npc ? p.name : n > 1 ? `${base} ${n}` : base;
		seats[p.id] = { ...p, name };
		if (!p.npc) names.set(p.name, name);
		for (const old of former[p.id] ?? []) if (old !== p.name || !p.npc) names.set(old, name);
		// A file does not say what a player was called before, but the log knows who came and who took over.
		for (const e of log)
			if ((e.type === 'join' || e.type === 'takeOver') && e.seat === p.id)
				for (const old of [e.data?.name, e.data?.before]) if (typeof old === 'string') names.set(old, name);
	}
	const word = [...names.keys()]
		.filter((x) => x.length > 2)
		.sort((a, b) => b.length - a.length)
		.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		.join('|');
	const inside = word ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${word})(?![\\p{L}\\p{N}])`, 'gu') : null;
	const clean = (v: unknown): any => {
		if (typeof v === 'string') {
			const whole = names.get(v);
			if (whole) return whole;
			const faith = v.replace(CULT, (all, of, who) => (names.has(who) ? of + names.get(who) : all));
			return faith !== v || !inside ? faith : v.replace(inside, (x) => names.get(x)!);
		}
		if (Array.isArray(v)) return v.map(clean);
		if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]));
		return v;
	};
	return { seats, clean };
}

/** Reads another world, or the JSON export of one, and leaves out what the new world must not know. */
export function pack(
	state: Game,
	log: (LogEntry & { text?: string })[],
	lang: 'en' | 'de',
	former: Former = {}
): Legacy {
	const s: Game = { ...newGame(state.name, state.lang), ...state };
	const own = veil(s, log, lang, former);
	const things: Legacy['things'] = [];
	const race = (id: string | null) => (id ? (s.races[id]?.name ?? '') : '');
	for (const x of Object.values(s.races))
		things.push({
			...{ t: 'race', name: x.name, kind: x.kind, custom: x.custom, style: x.style },
			...{ hex: x.home, align: x.align, lost: x.gone }
		});
	for (const x of Object.values(s.cities))
		if (!x.gone) things.push({ t: 'city', name: x.name, of: race(x.race), hex: x.hex, level: x.level, align: x.align });
	for (const x of Object.values(s.avatars))
		if (!x.gone)
			things.push({
				t: 'avatar',
				name: x.name,
				of: race(x.race),
				kind: x.form,
				hex: x.hex,
				align: x.align,
				lost: !x.alive
			});
	for (const x of Object.values(s.artifacts)) {
		if (x.gone) continue;
		const at = x.place;
		const hex = at.t === 'hex' ? at.id : { avatar: s.avatars, city: s.cities, order: s.orders }[at.t]?.[at.id]?.hex;
		things.push({ t: 'artifact', name: x.name, kind: x.kind, hex, bonus: x.bonus, when: x.when });
	}
	/** A cult carries the name that its god had back then, which a file alone does not reveal. */
	const cultOf = (x: Game['orders'][string]) => x.name.replace(CULT, (_, of) => of + (own.seats[x.by]?.name ?? '?'));
	for (const x of Object.values(s.orders))
		if (!x.gone)
			things.push({ t: 'order', name: cultOf(x), kind: x.kind, of: race(x.race), hex: x.hex, align: x.align });

	const [en, de] = (['en', 'de'] as const).map((l) => ({ l, ...veil(s, log, l, former) }));
	const told = stories(log);
	const lines: OldLine[] = [];
	for (const e of log) {
		if (TABLE.test(e.type) || e.data?.quiet || e.seq < s.startSeq) continue;
		const say = ({ l, seats, clean }: typeof en) => {
			try {
				return sentence({ ...e, data: clean(e.data) }, { ...s, seats }, l);
			} catch {
				// A file from another version may tell of things this one does not know.
				return clean(e.text ?? '') as string;
			}
		};
		const list = [e.data.story, ...(told.get(e.seq) ?? []).map((x) => x.text)]
			.filter((x): x is string => typeof x === 'string' && !!x)
			.map((x) => own.clean(readable(x, s)) as string);
		lines.push({
			...{ a: e.age, r: e.round, y: e.year, en: say(en), de: say(de) },
			...(list.length ? { told: [...new Set(list)] } : {})
		});
	}
	return {
		name: s.name,
		map: s.map,
		things: things.map((x) => ({ ...x, name: own.clean(x.name), of: own.clean(x.of) })),
		lines: lines.slice(-MAX_LINES)
	};
}
