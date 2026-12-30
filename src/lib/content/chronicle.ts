import type { Entry, Game, SeatId } from '#lib/engine/index.ts';
import { t, type Locale } from '#lib/i18n.ts';
import { godName, godTitle, goalName } from './house.ts';
import { omenTarget, omenText } from './omen.ts';

const list = (names: unknown[], lang?: Locale) => {
	const all = names.filter(Boolean).map(String);
	return all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} ${t('and', {}, lang)} ${all.at(-1)}`;
};
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '');
const dice = (d: number[], m: number) => `${d.join('+')}${signed(m)} = ${d.reduce((a, b) => a + b, 0) + m}`;

/** What a vote is about, in words. */
export function subject(x: any, s: Game, lang?: Locale): string {
	const seat = (id: SeatId) => s.seats[id]?.name ?? '?';
	const p: Record<string, any> = { ...x, state: undefined };
	switch (x.k) {
		case 'preset':
			p.preset = t(`preset_${x.preset}`, {}, lang);
			break;
		case 'kind':
			p.kind = t(`kind_${x.kind}`, {}, lang);
			p.state = t(`state_${x.state}`, {}, lang);
			break;
		case 'terrain':
		case 'climate':
			p.name = t(`${x.k}_${x.id}`, {}, lang);
			p.state = t(x.on ? 'state_ok' : 'state_no', {}, lang);
			return t('vote_land', p, lang);
		case 'landPreset':
			p.preset = t(`lands_${x.preset}`, {}, lang);
			break;
		case 'default':
			p.name = x.terrain ? t(`terrain_${x.terrain}`, {}, lang) : t(`climate_${x.climate}`, {}, lang);
			break;
		case 'setting':
			p.name = settingName(x.path, lang);
			p.value = settingValue(x.value, lang, x.path);
			break;
		case 'paletteAdd':
			return t(`vote_paletteAdd_${x.list}`, p, lang);
		case 'object':
		case 'rollback':
			p.reason = x.reason ? `: ${x.reason}` : '';
			return t(`vote_${x.k}`, p, lang) + (x.entry ? ` (${sentence(x.entry, s, lang)})` : '');
		case 'skip':
		case 'host':
			p.name = seat(x.seat);
			break;
		case 'align': {
			const table: any = { race: s.races, city: s.cities, order: s.orders, army: s.armies, avatar: s.avatars };
			p.name = table[x.target.t]?.[x.target.id]?.name ?? '?';
			p.dir = t(x.dir > 0 ? 'towards_lawful' : 'towards_chaotic', {}, lang);
			p.why = t(`why_${x.why}`, {}, lang);
			break;
		}
		case 'bonus': {
			const mod = s.battles[x.battle]?.mods.find((m) => m.id === x.mod);
			p.name = mod ? modName(mod, lang) : '';
			return t(x.on ? 'vote_bonusOn' : 'vote_bonusOff', p, lang);
		}
	}
	return t(`vote_${x.k}`, p, lang);
}

/** What an open choice between several proposals is about. */
export function matter(x: any): string {
	if (x.k === 'default') return t(x.terrain ? 'poll_terrain' : 'poll_climate');
	return x.k === 'kind' ? t(`kind_${x.kind}`) : t(`poll_${x.k}`);
}
/** One of these proposals. */
export function proposal(x: any): string {
	if (x.k === 'default') return x.terrain ? t(`terrain_${x.terrain}`) : t(`climate_${x.climate}`);
	return x.k === 'kind' ? t(`state_${x.state}`) : t(x.k === 'preset' ? `preset_${x.preset}` : `lands_${x.preset}`);
}

export function modName(m: { key: string; note?: string }, lang?: Locale): string {
	if (m.key === 'custom') return m.note ?? '';
	return t(`mod_${m.key}`, {}, lang) + (m.note ? ` (${m.note})` : '');
}
export function settingValue(v: unknown, lang?: Locale, path = ''): string {
	if (path === 'turns.npc') return t(`harsh_${v}`, {}, lang);
	if (path === 'turns.director') return t(`teller_${v}`, {}, lang);
	return typeof v === 'boolean' ? t(v ? 'on' : 'off', {}, lang) : String(v);
}
/** "costs.shapeLand.0" becomes "Shape Land (First Age)". */
export function settingName(path: string, lang?: Locale): string {
	const [group, key, age] = path.split('.');
	const suffix = age !== undefined ? ` (${t(`age_${age}`, {}, lang)})` : '';
	if (group === 'costs') return t(`power_${key}`, {}, lang) + suffix;
	if (group === 'durations')
		return `${t('set_duration', {}, lang)}: ${key === 'attack' ? t('attack', {}, lang) : t(`power_${key}`, {}, lang)}`;
	if (group === 'rules') return t(`rule_${key}`, {}, lang);
	return t(`set_${group}_${key}`, {}, lang) + suffix;
}

/** What was recorded in a companion world. Such an entry knows no hexes, and much of it may be left out. */
function paper(e: Entry, p: Record<string, any>, lang?: Locale): string | null {
	const d = e.data;
	const say = (key: string, more: object = {}) => t(`ev_paper_${key}`, { ...p, ...more }, lang);
	const both = (a?: string, b?: string) => (a && b ? `${a} (${b})` : a || b || '');
	switch (e.type) {
		case 'land': {
			const what = both(d.name, d.terrain && t(`terrain_${d.terrain}`, {}, lang));
			return say(what ? 'landOf' : 'land', { what });
		}
		case 'climate':
			return say(d.climate ? 'climateOf' : 'climate', { climate: t(`climate_${d.climate}`, {}, lang) });
		case 'alignLand':
			return say(d.dir > 0 ? 'purifyLand' : 'corruptLand');
		case 'race':
			return d.kind === 'custom' && !d.custom ? say('race') : null;
		case 'settle':
		case 'artifact':
			return say(e.type);
		case 'event':
			return d.title ? say('eventOf', { what: both(d.title, d.name) }) : d.name ? null : say('event');
		case 'catastrophe': {
			const what = both(d.name, d.other);
			return say(what ? 'catastropheOf' : 'catastrophe', { what });
		}
		case 'battle': {
			const end = d.lost ? ` ${say(`lost_${d.lost.how}`, { name: d.won === d.a ? d.d : d.a })}` : '';
			return say(d.won ? 'battleWon' : 'battle') + end;
		}
		case 'lost':
			return say(`lost_${d.how}`);
		case 'told':
			return d.text;
		case 'chance':
		case 'chanceStopped':
			return say(e.type, { title: t(`omen_${d.event}_t`, {}, lang), text: t(`omen_${d.event}_e`, {}, lang) });
	}
	return null;
}

/** One sentence for the chronicle, in the reader's language. Names stay as players typed them. */
export function sentence(e: Entry, s: Game, lang?: Locale): string {
	const d = e.data;
	const p: Record<string, any> = { ...d, who: e.seat ? (s.seats[e.seat]?.name ?? '?') : t('nobody', {}, lang) };
	if (d.paper) {
		// The price is told next to the sentence, and what a companion world does not know stays out of it.
		const { paper: _paper, where = '', ...rest } = d;
		const line = paper(e, p, lang) ?? sentence({ ...e, data: rest }, s, lang);
		return where ? `${line} ${t('ev_paper_where', { where: where.replace(/\.+$/, '') }, lang)}` : line;
	}
	if (d.count) p.area = t('hexes_n', { n: d.count }, lang);
	let key = `ev_${e.type}`;
	const tr = (k: string) => t(k, {}, lang);
	const dir = () => (p.dir = tr(d.dir > 0 ? 'towards_lawful' : 'towards_chaotic'));
	switch (e.type) {
		case 'land':
		case 'city':
		case 'start':
			p.terrain = tr(`terrain_${d.terrain}`);
			if (d.climate) p.climate = tr(`climate_${d.climate}`);
			break;
		case 'climate':
			p.climate = tr(`climate_${d.climate}`);
			break;
		case 'alignLand':
			key = d.dir > 0 ? 'ev_purifyLand' : 'ev_corruptLand';
			break;
		case 'align':
			p.value = d.value > 0 ? `+${d.value}` : d.value < 0 ? `−${-d.value}` : '0';
			key = d.dir > 0 ? 'ev_purify' : 'ev_corrupt';
			if (d.along?.length) {
				key += 'Along';
				p.along = list(d.along, lang);
			}
			break;
		case 'alignFree':
			dir();
			p.why = tr(`why_${d.why}`);
			break;
		case 'eventAlign':
			dir();
			break;
		case 'eventSize':
		case 'grow':
			p.level = tr(`size_${d.level}`);
			break;
		case 'race':
			p.kind = d.kind === 'custom' ? d.custom : tr(`kind_${d.kind}`);
			if (d.with?.length) {
				key = 'ev_raceWith';
				p.others = list(d.with, lang);
			}
			if (d.from) key += 'From';
			break;
		case 'advance':
			p.target = d.who;
			break;
		case 'landmark':
			p.kind = tr(`landmark_${d.kind}`);
			break;
		case 'river':
			key = d.longer ? 'ev_riverLonger' : d.name ? 'ev_river' : 'ev_riverPlain';
			break;
		case 'build':
			p.building = d.name ? `${d.name} (${tr(`building_${d.building}`)})` : tr(`building_${d.building}`);
			break;
		case 'avatar':
			if (d.epithet) p.name = `${d.name}, ${d.epithet}`;
			break;
		case 'order':
			p.kind = tr(`order_${d.kind}`);
			break;
		case 'endTurn':
			key = `ev_endTurn_${d.how}`;
			break;
		case 'round':
			p.round = e.round;
			p.year = e.year;
			break;
		case 'age':
			p.age = tr(`age_${d.age}`);
			break;
		case 'declare':
			key = d.attack ? 'ev_declareAttack' : d.name ? 'ev_declareNamed' : 'ev_declare';
			p.what = tr(
				`power_${d.what === 'align' || d.what === 'alignLand' || d.what === 'advance' ? `${d.what}Any` : d.what}`
			);
			break;
		case 'fail':
			p.what =
				d.what === 'attack'
					? tr('attack')
					: tr(
							`power_${d.what === 'align' || d.what === 'alignLand' || d.what === 'advance' ? `${d.what}Any` : d.what}`
						);
			p.why = reject(d.why, d.params ?? {}, lang);
			break;
		case 'pledge':
			key = d.amount ? 'ev_pledge' : 'ev_pledgeEnd';
			break;
		case 'ageWish':
			key = d.on ? 'ev_ageWish' : 'ev_ageWishEnd';
			break;
		case 'voteOpen':
			key = e.seat ? 'ev_voteOpen' : 'ev_voteApp';
			p.subject = subject(d.subject, s, lang);
			break;
		case 'voteEnd':
			key = d.yes ? 'ev_voteYes' : 'ev_voteNo';
			p.subject = subject(d.subject, s, lang);
			p.coin = d.coin ? ` ${tr('byCoin')}` : '';
			break;
		case 'paletteAdd':
		case 'paletteDrop':
			p.list = tr(`palette_${d.list}`);
			break;
		case 'setting':
			p.name = settingName(d.path, lang);
			p.value = settingValue(d.value, lang, d.path);
			break;
		case 'npc':
			key = d.before ? 'ev_npcAfter' : 'ev_npc';
			p.temper = tr(`temper_${d.temper}`);
			break;
		case 'gm':
			if (!d.name) key = 'ev_gmNone';
			break;
		case 'battle':
		case 'attackEmpty':
			p.names = list(d.names, lang);
			p.foes = d.foes?.length ? list(d.foes, lang) : (d.city ?? '');
			break;
		case 'clash':
			p.left = dice(d.da, d.ma);
			p.right = dice(d.dd, d.md);
			break;
		case 'field':
			key = d.rounds.length > 1 ? 'ev_fieldMore' : 'ev_field';
			p.round = d.from;
			p.to = d.from + d.rounds.length - 1;
			p.losses = list(
				d.lost.map(([name, n]: [string, number]) => t(n ? 'ev_field_lost' : 'ev_field_none', { name, count: n }, lang)),
				lang
			);
			break;
		case 'ordersForced':
			p.names = list(d.names, lang);
			break;
		case 'reform':
			if (d.filled) key = 'ev_reformFilled';
			break;
		case 'duel':
			p.left = dice(d.da, d.la + d.ma);
			p.right = dice(d.dd, d.ld + d.md);
			break;
		case 'fate':
			key = `ev_fate_${d.fate}`;
			break;
		case 'outcome':
			key = d.fate
				? `ev_outcome_${d.fate}`
				: d.destroyed?.length
					? 'ev_outcome_destroyed'
					: d.winner === 'a'
						? 'ev_outcome_won'
						: 'ev_outcome_held';
			p.names = list(d.destroyed ?? [], lang);
			break;
		case 'catastrophe': {
			const parts = (d.hits ?? []).map((h: any) => t(`hit_${h.how}`, h, lang));
			if (d.terrain) parts.unshift(t('hit_terrain', { terrain: tr(`terrain_${d.terrain}`) }, lang));
			if (d.climate) parts.unshift(t('hit_climate', { climate: tr(`climate_${d.climate}`) }, lang));
			p.effects = parts.length ? `: ${parts.join(', ')}` : '';
			break;
		}
		case 'omen':
			p.title = omenText(d, 't', lang);
			p.text = omenText(d, 'a', lang);
			break;
		case 'omenEnd':
			p.text = omenText(d, 'd', lang);
			break;
		case 'omenGive':
		case 'omenUse':
		case 'omenVoid':
		case 'omenMove':
		case 'omenAverted':
			p.title = omenText(d, 't', lang);
			p.target = omenTarget(d, lang);
			p.names = list(d.by ?? [], lang);
			break;
		case 'gods':
			p.list = d.list
				.map((x: any) =>
					t(
						'ev_god',
						{
							who: s.seats[x.seat]?.name ?? '?',
							god: godTitle(e.age, x.god, lang),
							marks: t('marks_n', { n: x.marks }, lang)
						},
						lang
					)
				)
				.join(', ');
			break;
		case 'goals':
			p.list = d.row.map((x: string) => goalName(e.age, x, lang)).join(', ');
			break;
		case 'goal':
			p.name = goalName(d.age, d.card, lang);
			break;
		case 'goalNew':
			p.name = goalName(d.age, d.card, lang);
			if (d.out) {
				key = 'ev_goalSwap';
				p.out = goalName(d.age, d.out, lang);
			}
			break;
		case 'epilogue':
			p.god = godName(2, d.god, lang);
			break;
		case 'named':
			if (d.removed) key = 'ev_unnamed';
			break;
		case 'undo':
			if (!d.what) break;
			key = `ev_undo_${d.why}${d.steps > 1 ? 'More' : ''}`;
			p.n = d.steps;
			p.reason = d.reason ? ` (${d.reason})` : '';
			p.what = sentence(d.what, s, lang);
			break;
		case 'eventMark':
			key = d.good ? 'ev_eventBoon' : 'ev_eventBane';
			break;
	}
	return t(key, p, lang);
}

/** Why something is not possible, in words. */
export function reject(code: string, params: Record<string, any> = {}, lang?: Locale): string {
	const p = { ...params };
	if (p.terrain) p.terrain = t(`terrain_${p.terrain}`, {}, lang);
	if (p.climate) p.climate = t(`climate_${p.climate}`, {}, lang);
	if (code === 'needReason') return t(`x_reason_${params.why}`, p, lang);
	return t(`x_${code}`, p, lang);
}
export { list as join };
