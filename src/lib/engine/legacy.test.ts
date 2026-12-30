import { describe, expect, it } from 'vitest';
import { distance, neighbours } from './hex.ts';
import { BECAME, cost, heirs, relicAt, seeded, tryAction, wear, weather, type WorldMap } from './index.ts';
import { has } from './catalog.ts';
import { Table } from './testing/table.ts';

/** A world with a little of everything, as the browser hands it over. */
function legacy(more: object = {}) {
	const t = new Table(7).begin();
	const map = t.state.map!;
	const [a, b, c, d] = t.landHexes().filter((_, i) => i % 5 === 0);
	return {
		do: 'before',
		name: 'Old Aerd',
		map: structuredClone(map) as WorldMap,
		things: [
			{ t: 'race', name: 'Aerindi', kind: 'elf', style: 'elven', hex: a, align: 0, lost: false },
			{ t: 'race', name: 'Gorrak', kind: 'orc', style: 'orcish', hex: b, align: 0, lost: true },
			{ t: 'city', name: 'Karadum', of: 'Aerindi', hex: a, level: 3, align: 0 },
			{ t: 'order', name: 'Order of the Lantern', kind: 'scholars', of: 'Aerindi', hex: b, align: 0 },
			{ t: 'avatar', name: 'Maleth', kind: 'demon', hex: c, align: -3 },
			{ t: 'artifact', name: 'Nightblade', kind: 'weapon', hex: d, bonus: -1, when: { on: 'attack' } }
		],
		...more
	};
}
/** A new world on it, in the set-up. */
function next(seed = 1) {
	const t = new Table(seed);
	t.must('a', legacy());
	return t;
}
const of = (t: Table, kind: string) => Object.values(t.state.before!.things).find((x) => x.t === kind)!;
function start(t: Table) {
	while (t.state.phase !== 'playing') t.must('a', { do: 'advance' });
	return t;
}

describe('names wear down', () => {
	it('but stay words, and always change', () => {
		const rnd = seeded(3);
		for (const n of ['Karadum', 'Aerindi', 'Umbral Maw', 'Hohenburg', 'Silberheim', 'Ys', 'Lo', 'Bryn', 'Þórr', '龍'])
			for (let i = 0; i < 30; i++) {
				const w = wear(n, 'en', rnd);
				expect(w).not.toBe(n);
				expect(w.length).toBeGreaterThan(2);
				expect(w.length).toBeLessThanOrEqual(60);
			}
	});
	it('never to a name that is taken', () => {
		const used = new Set<string>();
		for (let i = 0; i < 40; i++) {
			const w = wear('Karadum', 'de', seeded(i), used).toLowerCase();
			if (!w.startsWith('alt-')) expect(used.has(w)).toBe(false);
			used.add(w);
		}
	});
});

describe('the land', () => {
	const old = legacy().map;
	it('changes a little, or a lot, or not at all', () => {
		const n = (w: 'none' | 'little' | 'much') =>
			weather(old, w, 5, new Set()).terrain.filter((x, i) => x !== old.terrain[i]).length;
		expect(n('none')).toBe(0);
		expect(n('little')).toBeGreaterThan(0);
		expect(n('much')).toBeGreaterThan(n('little'));
		expect(n('much')).toBeLessThan(old.terrain.length / 3);
	});
	it('is the same for the same seed, and never drowns a city', () => {
		const towns = new Set(old.terrain.flatMap((x, i) => (has(x, 'water') ? [] : [i])));
		for (let seed = 0; seed < 30; seed++) {
			const m = weather(old, 'much', seed, towns);
			expect(m).toEqual(weather(old, 'much', seed, towns));
			for (const h of towns) expect(has(m.terrain[h], 'water')).toBe(false);
		}
	});
	it('keeps rivers in one piece that ends at the water', () => {
		let count = 0;
		for (let seed = 0; seed < 60; seed++) {
			const t = new Table(seed);
			t.begin([], { seed, rivers: 12, land: 60 });
			const m = weather(t.state.map!, 'much', seed, new Set());
			for (const r of Object.values(m.rivers)) {
				count++;
				expect(r.hexes.length).toBeGreaterThan(1);
				expect(new Set(r.hexes).size).toBe(r.hexes.length);
				for (let i = 1; i < r.hexes.length; i++) expect(neighbours(m, r.hexes[i - 1])).toContain(r.hexes[i]);
				for (const h of r.hexes.slice(1, -1)) expect(has(m.terrain[h], 'water')).toBe(false);
			}
		}
		expect(count).toBeGreaterThan(50);
	});
});

describe('the set-up', () => {
	it('rolls a fate and a name for everything', () => {
		const t = next();
		const b = t.state.before!;
		expect(b.name).toBe('Old Aerd');
		expect(Object.keys(b.things)).toHaveLength(6);
		for (const x of Object.values(b.things)) {
			expect(BECAME[x.t]).toContain(x.fate);
			expect(x.now).not.toBe(x.name);
		}
		expect(t.state.imported).toBe(true);
		expect(t.state.settings.map).toMatchObject({ w: 12, h: 10 });
	});
	it('leaves descendants of at least one people, and none of an extinct one', () => {
		for (let seed = 1; seed < 40; seed++) {
			const t = next(seed);
			expect(heirs(t.state).map((x) => x.name)).toEqual(['Aerindi']);
		}
	});
	it('lets the lead change, rename and roll again each of them', () => {
		const t = next();
		const city = of(t, 'city').id;
		t.must('a', { do: 'relic', id: city, fate: 'ruin' });
		t.must('a', { do: 'relic', id: city, now: 'Kardun' });
		expect(of(t, 'city')).toMatchObject({ fate: 'ruin', now: 'Kardun' });
		expect(t.state.map!.places[city]).toMatchObject({ kind: 'ruin', name: 'Kardun', by: null });
		t.must('a', { do: 'relic', id: city, fate: 'gone' });
		expect(t.state.map!.places[city]).toBeUndefined();
		const others = Object.values(t.state.before!.things).filter((x) => x.id !== city);
		t.must('a', { do: 'relic', id: city, roll: true });
		expect(Object.values(t.state.before!.things).filter((x) => x.id !== city)).toEqual(others);
		t.must('a', { do: 'relic' });
		expect(t.send('a', { do: 'relic', id: city, fate: 'saint' })).toMatchObject({ code: 'bad' });
		expect(t.send('a', { do: 'relic', id: 'constructor', fate: 'gone' })).toMatchObject({ code: 'missing' });
		expect(t.send('b', { do: 'relic' })).toMatchObject({ code: 'hostOnly' });
		expect(t.send('b', legacy())).toMatchObject({ code: 'hostOnly' });
	});
	it('changes the land without touching the fates', () => {
		const t = next();
		const { things } = t.state.before!;
		const land = t.state.map!.terrain;
		t.must('a', { do: 'weather', wear: 'none' });
		expect(t.state.map!.terrain).toEqual(t.state.before!.land!.terrain);
		t.must('a', { do: 'weather', wear: 'little' });
		expect(t.state.map!.terrain).toEqual(land);
		t.must('a', { do: 'weather', wear: 'much', roll: true });
		expect(t.state.map!.terrain).not.toEqual(land);
		expect(t.state.before!.things).toEqual(things);
	});
	it('goes back to a map of its own', () => {
		for (const c of [
			{ do: 'before', off: true },
			{ do: 'gen', seed: 4 }
		]) {
			const t = next();
			t.must('a', c);
			expect(t.state).toMatchObject({ before: null, imported: false, map: null });
			start(t);
			expect(t.state.before).toBeNull();
		}
		const t = next();
		t.must('a', { do: 'importMap', map: legacy().map });
		expect(t.state.before).toBeNull();
	});
	it('trusts nothing in a file', () => {
		const t = new Table(1);
		const bad = { t: 'race', name: 'X', kind: 'nothing', hex: 3 };
		const things = [
			null,
			bad,
			{ ...bad, t: '__proto__' },
			{ t: 'city', name: '', hex: 3 },
			{ t: 'city', name: 'Far', hex: 1e6 },
			{ t: 'city', name: 'Half', hex: 1.5 },
			{ t: 'artifact', name: 'Odd', kind: 'x', hex: 3, bonus: 99, when: { on: 'form', is: 'x' } },
			...Array.from({ length: 900 }, (_, i) => ({ t: 'city', name: `C${i}`, hex: 3, level: 1e9 }))
		];
		t.must('a', legacy({ things }));
		const list = Object.values(t.state.before!.things);
		expect(list.length).toBeLessThanOrEqual(400);
		expect(list[0]).toMatchObject({ name: 'Odd', kind: 'other', bonus: 1, when: { on: 'always' } });
		expect(list[1].level).toBe(9);
		expect(t.send('a', legacy({ map: { w: 5 } }))).toMatchObject({ code: 'file' });
		expect(t.send('a', legacy({ name: '' }))).toMatchObject({ code: 'name' });
	});
	it('ends with the first round', () => {
		const t = start(next());
		expect(t.state.before!.land).toBeNull();
		expect(t.events.find((e) => e.type === 'legacy')?.data).toEqual({ name: 'Old Aerd' });
		for (const c of [legacy(), { do: 'relic' }, { do: 'weather', roll: true }])
			expect(t.send('a', c)).toMatchObject({ code: 'started' });
	});
});

describe('descendants', () => {
	const ready = () => {
		const t = next();
		t.must('a', { do: 'relic', id: of(t, 'race').id, fate: 'lives' });
		start(t);
		t.give(t.turn, 100);
		return t;
	};
	const make = (t: Table, more: object = {}) => ({
		...{ do: 'createRace', name: 'Erindi', style: 'elven', hex: t.landHexes()[0], from: of(t, 'race').id },
		...more
	});
	it('cost two power less, once, and keep their kind', () => {
		const t = ready();
		const me = t.turn;
		const full = cost(t.state, me, { do: 'createRace', kind: 'elf' })[0].value;
		expect(cost(t.state, me, make(t)).map((x) => [x.key, x.value])).toEqual([
			['createRace', full],
			['heir', -2]
		]);
		t.must(me, { do: 'act', action: make(t, { kind: 'dragon' }) });
		const race = Object.values(t.state.races)[0];
		expect(race).toMatchObject({ kind: 'elf', from: 'Aerindi', name: 'Erindi' });
		expect(t.state.seats[me].power).toBe(100 - full + 2);
		expect(t.events.findLast((e) => e.type === 'race')?.data.from).toBe('Aerindi');
		expect(heirs(t.state)).toEqual([]);
		expect(t.send(me, { do: 'act', action: make(t) })).toMatchObject({ code: 'missing' });
		// Taking it back frees them again.
		t.must(me, { do: 'undo' });
		expect(heirs(t.state)).toHaveLength(1);
	});
	it('may appear even where their kind is not on the list', () => {
		const t = ready();
		t.state = { ...t.state, raceList: { ...t.state.raceList, kinds: { ...t.state.raceList.kinds, elf: 'no' } } };
		const plain = { do: 'createRace', kind: 'elf', name: 'New', hex: t.landHexes()[0] };
		expect(t.send(t.turn, { do: 'act', action: plain })).toMatchObject({ code: 'kindForbidden' });
		expect(t.send(t.turn, { do: 'act', action: make(t) })).toMatchObject({ ok: true });
	});
});

describe('a hidden artifact', () => {
	const ready = (seed = 1) => {
		const t = next(seed);
		t.must('a', { do: 'relic', id: of(t, 'artifact').id, fate: 'hidden' });
		start(t);
		t.give(t.turn, 500);
		const me = t.turn;
		const hex = t.landHexes()[0];
		t.must(me, { do: 'act', action: { do: 'createAvatar', name: 'Seeker', hex, form: 'mortal', calling: 'thief' } });
		return { t, me, avatar: Object.keys(t.state.avatars)[0] };
	};
	it('is found by an avatar who comes within a hex of it', () => {
		for (let seed = 1; seed < 9; seed++) {
			const { t, me, avatar } = ready(seed);
			const x = of(t, 'artifact');
			const sites = x.sites!;
			const spot = sites[t.hidden.order(`hoard:${x.id}`, sites.length)[0]];
			expect(sites.every((h) => distance(t.state.map!, h, t.state.map!.places[x.id].hexes[0]) <= 2)).toBe(true);
			expect(relicAt(t.state, t.state.map!.places[x.id].hexes[0]).map((y) => y.id)).toContain(x.id);
			t.must(me, { do: 'act', action: { do: 'commandAvatar', avatar, task: 'move', to: spot } });
			const found = Object.values(t.state.artifacts)[0];
			expect(found).toMatchObject({
				...{ name: 'Nightblade', kind: 'weapon', bonus: -1, when: { on: 'attack' }, by: me },
				place: { t: 'avatar', id: avatar }
			});
			expect(t.state.map!.places[x.id]).toBeUndefined();
			expect(of(t, 'artifact').taken).toBe(found.id);
		}
	});
	it('stays hidden from a search in the wrong place, which cannot be taken back', () => {
		for (let seed = 1; seed < 30; seed++) {
			const { t, me, avatar } = ready(seed);
			const x = of(t, 'artifact');
			const spot = x.sites![t.hidden.order(`hoard:${x.id}`, x.sites!.length)[0]];
			const m = t.state.map!;
			const wrong = x.sites!.find((h) => distance(m, h, spot) > 1 && h !== t.state.avatars[avatar].hex);
			if (wrong === undefined) continue;
			const move = { do: 'commandAvatar', avatar, task: 'move', to: wrong };
			// The preview in the browser gives nothing away.
			const preview = tryAction(t.state, me, move);
			expect(preview.ok && preview.events.map((e) => e.type)).toEqual(['avatarMove']);
			t.must(me, { do: 'act', action: move });
			expect(t.state.artifacts).toEqual({});
			expect(of(t, 'artifact').sought).toContain(wrong);
			expect(of(t, 'artifact').sought).not.toContain(spot);
			expect(t.events.at(-1)).toMatchObject({ type: 'relicSought', dice: true });
			return;
		}
		throw new Error('never');
	});
});
