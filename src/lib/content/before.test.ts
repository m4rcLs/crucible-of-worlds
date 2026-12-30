import { describe, expect, test } from 'vitest';
import { Table } from '#lib/engine/testing/table.ts';
import { known } from '#lib/shared.ts';
import { formerNames, pack } from './before.ts';

function played() {
	const t = new Table(2, ['a', 'b']).begin([['power.start', 200]]);
	t.must('a', { do: 'profile', name: 'Annabel', symbol: 'sun' });
	t.must('b', { do: 'profile', name: 'Benedikt', symbol: 'moon' });
	const a = t.turn;
	const b = a === 'a' ? 'b' : 'a';
	const name = (id: string) => t.state.seats[id].name;
	const [here, there] = t.landHexes();
	const act = (id: string, action: any) => t.must(id, { do: 'act', action });
	act(a, {
		do: 'createRace',
		kind: 'elf',
		name: 'Aerindi',
		style: 'elven',
		hex: here,
		story: `${name(b)} wept.`
	});
	const race = Object.keys(t.state.races)[0];
	act(a, { do: 'commandRace', task: 'city', race, hex: here, name: `${name(a)}'s Rest` });
	act(a, { do: 'createAvatar', name: 'Maleth', hex: there, form: 'demon', calling: 'fighter', align: -2, race });
	t.must(a, { do: 'story', seq: t.events.find((e) => e.type === 'city')!.seq, text: 'It was built in one night.' });
	return { t, a, b, race, here, there };
}
const log = (t: Table) => t.events.filter(known).map(({ p: _p, ...e }) => JSON.parse(JSON.stringify(e)));

describe('what an old world hands on', () => {
	test('everything that was there, with its place', () => {
		const { t, here, there } = played();
		const old = pack(t.state, log(t), 'en');
		expect(old.name).toBe('Test');
		expect(old.map).toEqual(t.state.map);
		const by = (kind: string) => old.things.filter((x) => x.t === kind);
		expect(by('race')).toEqual([
			{
				t: 'race',
				name: 'Aerindi',
				kind: 'elf',
				custom: '',
				style: 'elven',
				hex: here,
				align: 0,
				lost: false,
				of: undefined
			}
		]);
		expect(by('city')[0]).toMatchObject({ of: 'Aerindi', hex: here, level: 1 });
		expect(by('avatar')[0]).toMatchObject({ name: 'Maleth', kind: 'demon', hex: there, align: -2 });
		expect(by('order')).toHaveLength(1);
	});
	test('its chronicle in both languages, without matters of the table', () => {
		const { t } = played();
		const { lines } = pack(t.state, log(t), 'en');
		expect(lines.some((x) => /creates a people: Aerindi/.test(x.en) && /erschafft ein Volk: Aerindi/.test(x.de))).toBe(
			true
		);
		expect(lines.flatMap((x) => x.told ?? [])).toContain('It was built in one night.');
		expect(lines.some((x) => /joins|ends the turn|Round/.test(x.en))).toBe(false);
	});
	test('but never the name of a player', () => {
		const { t, a } = played();
		// The cult of a people still carries the name that its god had back then.
		t.must(a, { do: 'profile', name: 'Newname', symbol: 'sun' });
		for (const lang of ['en', 'de'] as const) {
			const { map: _map, ...rest } = pack(t.state, log(t), lang, formerNames(t.events));
			const text = JSON.stringify(rest);
			for (const n of ['Annabel', 'Benedikt', 'Newname']) expect(text).not.toContain(n);
			expect(text).toMatch(lang === 'en' ? /(Sun|Moon)( 2)? wept\./ : /(Sonne|Mond)( 2)? wept\./);
		}
	});
	test('and a file from elsewhere breaks nothing', () => {
		const { t } = played();
		const odd = [
			{ type: 'omen', seq: 1e6, data: {}, a: 0 },
			{ type: 'battle', seq: 1e6 + 1, data: { names: 5 }, text: 'A battle.' },
			{ type: 'new-thing', seq: 1e6 + 2, data: {}, text: 'x' }
		] as any;
		expect(() => pack(t.state, odd, 'en')).not.toThrow();
	});
});
