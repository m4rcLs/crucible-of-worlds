import { TASKS } from '#lib/engine/index.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import * as C from '#lib/engine/catalog.ts';
import { costKeys, defaults, houseRules, optionalRules } from '#lib/engine/settings.ts';
import { drills, heroOrders, orderTypes, troopTypes } from '#lib/engine/field.ts';
import { SIZES } from '#lib/engine/hex.ts';
import { recordKeys, steps, sums } from '#lib/engine/tally.ts';
import { BECAME, fateKeys, goalCards, GODS, weathers } from '#lib/engine/index.ts';
import { FLAWS, GIFTS } from '#lib/npc/tempers.ts';
import { DISCORD, NOTICES } from '#lib/shared.ts';
import { sentence } from './chronicle.ts';
import { groups, terms } from './glossary.ts';
import { TOPICS } from './questions.ts';

const read = (l: string) => JSON.parse(readFileSync(`messages/${l}.json`, 'utf8')) as Record<string, string>;
const en = read('en');
const de = read('de');
const files = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
		f.name === 'paraglide'
			? []
			: f.isDirectory()
				? files(`${dir}/${f.name}`)
				: /\.(ts|svelte)$/.test(f.name) && !f.name.includes('.test.')
					? [`${dir}/${f.name}`]
					: []
	);
const code = files('src').map((f) => [f, readFileSync(f, 'utf8')] as const);
const all = (re: RegExp, only = '') =>
	new Set(code.filter(([f]) => f.includes(only)).flatMap(([, s]) => [...s.matchAll(re)].map((m) => m[1])));
const params = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

describe('texts', () => {
	test('both languages have the same keys and values to fill in', () => {
		expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
		expect(Object.keys(en).filter((k) => String(params(en[k])) !== String(params(de[k])))).toEqual([]);
		expect(Object.keys(en).filter((k) => !en[k].trim() || !de[k].trim())).toEqual([]);
	});
	test('every text used in the code exists', () => {
		const need = new Set([
			...all(/\bt\(\s*'(\w+)'/g),
			...all(/\btext\(\s*'((?:push|discord)_\w+)'/g, 'server/'),
			...all(/\btr\(\s*'(\w+)'/g),
			...all(/key: '(push_\w+)'/g)
		]);
		const two = code.flatMap(([, s]) =>
			[...s.matchAll(/\bt\([^'`]*?\? '(\w+)' : (?:[^'`]*\? '(\w+)' : )?'(\w+)'/g)].flatMap((m) =>
				[m[1], m[2], m[3]].filter(Boolean)
			)
		);
		for (const k of two) need.add(k);
		expect([...need].filter((k) => !(k in en) && !['icon'].includes(k)).sort()).toEqual([]);
	});
	test('every text put together from lists exists', () => {
		const need: string[] = [];
		const add = (prefix: string, list: Iterable<string | number>, end = '') => {
			for (const x of list) need.push(`${prefix}_${x}${end}`);
		};
		add('terrain', C.terrains);
		add('picture_rule', ['own', 'people', 'law', 'seen', 'removed']);
		add('picture_no', ['off', 'full', 'file', 'size', 'rights']);
		for (const [k, n] of Object.entries(TOPICS))
			add(
				`ask_${k}`,
				Array.from({ length: n }, (_, i) => i + 1)
			);
		add('trait', new Set(Object.values(C.TERRAINS).flat()));
		add('climate', C.climates);
		add('kind', C.kinds);
		add('preset', C.presets);
		add('preset', C.presets, '_s');
		add('form', C.forms);
		add('calling', C.callings);
		for (const end of ['', '_s']) {
			add('temper', [...C.tempers, 'random'], end);
			add('harsh', C.harshness, end);
		}
		for (const k of C.tempers) add(`npc_end_${k}`, [1, 2, 3]);
		for (const end of ['', '_s']) add('teller', C.directors, end);
		for (const end of ['t', 'a', 'e', 'd']) add('omen', fateKeys, `_${end}`);
		add('gift', C.gifts);
		add('omen', ['good', 'bad', 'mixed']);
		add('omen_way', ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
		add('tension', [0, 1, 2]);
		for (const k of ['wild', 'sea']) add(`place_${k}`, ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se', 'c']);
		add('place', ['city', 'region', 'race']);
		add(
			'npc_gift',
			GIFTS.map((_, i) => i + 1)
		);
		add(
			'npc_flaw',
			FLAWS.map((_, i) => i + 1)
		);
		add('tier', C.tiers);
		add('tier', C.tiers, '_s');
		add('building', C.buildings);
		add('order', C.orderKinds);
		add('artifact', C.artifactKinds);
		add('landmark', [...C.landmarks, ...C.remains]);
		for (const [k, list] of Object.entries(BECAME)) for (const end of ['', '_s', '_l']) add(`became_${k}`, list, end);
		add('became', ['race_taken', 'artifact_taken']);
		add('old_land', weathers);
		add('symbol', C.symbols);
		add('color', C.colors.keys());
		add('size_map', Object.keys(SIZES));
		add('power', costKeys);
		const rules = [...optionalRules, ...houseRules, 'citySize', 'avatars'];
		add('rule', rules);
		add('rule', rules, '_s');
		GODS.forEach((list, age) => {
			for (const end of ['', '_t', '_f', '_c']) add(`god_${age}`, list.keys(), end);
		});
		goalCards.forEach((list, age) => {
			for (const end of ['', '_s']) add(`goal_${age}`, list, end);
		});
		add('god_cat', [0, 1, 2]);
		add('troop', troopTypes);
		for (const end of ['', '_s']) {
			add('do', orderTypes, end);
			add('hero', heroOrders, end);
		}
		add('rep', orderTypes);
		add('drill', drills);
		add('subject', [...C.subjects, 'none']);
		add('field', ['craft', 'lore', 'none']);
		add('notice', NOTICES);
		add('discord', DISCORD);
		for (const [group, x] of Object.entries(defaults()))
			if (!['costs', 'durations', 'rules'].includes(group)) add(`set_${group}`, Object.keys(x as object));
		add('glossary', groups);
		for (const x of terms) add(`g_${x.id}`, ['t', 's', 'l', 'w']);
		const options = all(/\{ key: '(\w+)', group/g, 'explain');
		add('power', options);
		add('tip', options);
		add('group', all(/, group: '(\w+)'/g, 'explain'));
		add('idea', all(/add\(\s*'(\w+)'/g, 'explain'));
		add('lock', all(/'lock([A-Z]\w+)'/g, 'explain'));
		add(
			'mod',
			[...all(/side[^{}]*, key: '(\w+)'/g, 'battle')].filter((x) => x !== 'custom')
		);
		add(
			'cost',
			[...all(/key: '(\w+)', value/g, 'engine/cost')].filter((x) => x !== 'erase')
		);
		add('hit', all(/how: '(\w+)'/g, 'engine/actions'));
		add(
			'style_group',
			new Set(
				readdirSync('src/lib/names/styles').map(
					(f) => JSON.parse(readFileSync(`src/lib/names/styles/${f}`, 'utf8')).group
				)
			)
		);
		add('numbers_sum', sums);
		add('numbers_record', recordKeys);
		add('numbers_pace', steps.pace.keys());
		add('numbers_align', ['land', 'race', 'city', 'avatar']);
		add('numbers_fate', ['alive', 'returned', 'fallen']);
		add('numbers_relation', ['war', 'alliance']);
		add('numbers_battle', ['a', 'd']);
		add('size', [0, 1, 2, 3, 4]);
		add('paper_do', ['battle', 'end', 'hand', 'note']);
		add('paper_end', ['ruin', 'taken', 'gone', 'dead']);
		add('ev_paper_lost', ['ruin', 'taken', 'gone', 'dead']);
		for (const [key, tasks] of Object.entries(TASKS)) add(`task_${key}`, tasks);
		for (const p of ['waiting', 'palette', 'races', 'lands', 'map']) need.push(`phase_${p}`, `phase_${p}_text`);
		expect([...new Set(need)].filter((k) => !(k in en))).toEqual([]);
	});
	test('every reason for a refusal has a text', () => {
		const codes = new Set<string>();
		for (const [f, s] of code) {
			if (!f.includes('engine/')) continue;
			for (const m of s.matchAll(/(?:need|Reject)\(/g)) {
				let depth = 1;
				let j = m.index + m[0].length;
				const from = j;
				while (depth && j < s.length) depth += { '(': 1, ')': -1 }[s[j++]] ?? 0;
				const c = s.slice(from, j - 1).match(/(?:^|,\s*)'(\w+)'(?:,\s*\{[^}]*\})?\s*,?\s*$/);
				if (c) codes.add(c[1]);
			}
		}
		codes.delete('needReason');
		expect(codes.size).toBeGreaterThan(50);
		expect([...codes].filter((c) => !(`x_${c}` in en))).toEqual([]);
	});
	test('what the group took back is told with who, why and what', () => {
		const s = { seats: { a: { name: 'Ann' }, b: { name: 'Ben' } } } as any;
		const base = { age: 1, round: 1, year: 0 };
		const what = { ...base, type: 'river', seat: 'b', data: {} };
		const line = (data: object) => sentence({ ...base, type: 'undo', seat: 'a', data: { what, ...data } }, s, 'en');
		expect(line({ why: 'object', reason: 'too wet', steps: 1 })).toMatch(
			/^The objection of Ann \(too wet\) succeeds\. Taken back: Ben /
		);
		expect(line({ why: 'rollback', reason: '', steps: 3 })).toMatch(
			/^On the proposal of Ann, the world goes back 3 steps, .*Ben /
		);
	});
	test('every event of the chronicle has a sentence', () => {
		const types = new Set([...all(/\.log\(\s*'(\w+)'/g, 'engine/')]);
		const quiet = [
			'phase',
			'profile',
			'forget',
			'mute',
			'lock',
			'setup',
			'ready',
			'palettePass',
			'agree',
			'orders',
			'equip',
			'described',
			'story',
			'change',
			'ballot',
			'bonuses',
			'alignLand',
			'align',
			'endTurn',
			'resume',
			'voteEnd',
			'eventMark',
			'fate',
			'outcome',
			'godKept',
			'epilogueSkip',
			'fix',
			'power',
			'mark',
			'swap'
		];
		expect([...types].filter((k) => !quiet.includes(k) && !(`ev_${k}` in en))).toEqual([]);
	});
});
