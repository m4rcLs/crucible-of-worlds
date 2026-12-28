import { describe, expect, it } from 'vitest';
import { area, connected, distance, neighbours, sizeFor } from './hex.ts';
import { alive, cost, explain, generate, nameless, newGame, readMap, replay, total, voided } from './index.ts';
import { COSTS, costKeys, defaults } from './settings.ts';
import { plan } from './field.ts';
import { ground } from './war.ts';
import { tally } from './tally.ts';
import { Table } from './testing/table.ts';

const race = (hex: number, more = {}) => ({
	do: 'act',
	action: { do: 'createRace', kind: 'elf', name: 'Aerindi', hex, ...more }
});

/** A world with a race and a city of player a, ready for more. */
function settled(settings: [string, unknown][] = [], seed = 1) {
	const t = new Table(seed).begin(settings);
	const hex = t.landHexes().find((h) => neighbours(t.state.map!, h).every((n) => t.state.map!.terrain[n] === 'grass'))!;
	t.until('a');
	t.give('a', 500);
	t.must('a', race(hex));
	const r = Object.keys(t.state.races)[0];
	t.must('a', { do: 'act', action: { do: 'commandRace', race: r, task: 'city', hex, name: 'Ilvanora' } });
	return { t, hex, r, c: Object.keys(t.state.cities)[0] };
}
const enemy = (t: Table, hex: number) => {
	const far = t.landHexes().find((h) => distance(t.state.map!, h, hex) === 2 && !t.state.map!.owner[h])!;
	t.until('b');
	t.give('b', 500);
	t.must('b', { do: 'act', action: { do: 'createRace', kind: 'orc', name: 'Morgat', hex: far } });
	const r = Object.values(t.state.races).find((x) => x.name === 'Morgat')!.id;
	t.must('b', { do: 'act', action: { do: 'commandRace', race: r, task: 'city', hex: far, name: 'Ugrok' } });
	const c = Object.values(t.state.cities).find((x) => x.name === 'Ugrok')!.id;
	t.must('b', { do: 'act', action: { do: 'commandCity', city: c, task: 'army', name: 'Horde' } });
	return { r, c, hex: far, army: Object.values(t.state.armies).find((x) => x.name === 'Horde')!.id };
};

describe('hexes', () => {
	const m = { w: 12, h: 10 };
	it('knows neighbours in both directions', () => {
		for (let i = 0; i < 120; i++)
			for (const n of neighbours(m, i)) {
				expect(neighbours(m, n)).toContain(i);
				expect(distance(m, i, n)).toBe(1);
			}
	});
	it('builds connected areas of the right size', () => {
		for (const size of [1, 3, 7, 19]) {
			const a = area(m, 54, size);
			expect(a).toHaveLength(size);
			expect(connected(m, a)).toBe(true);
		}
	});
});

describe('rulebook examples', () => {
	it('First Age, 10 points, three times Shape Land: 1 point left and bonus +1', () => {
		const t = new Table().begin();
		const id = t.turn;
		t.give(id, 10);
		for (const h of t.landHexes().slice(0, 3))
			t.must(id, { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [h] } });
		expect(t.state.seats[id].power).toBe(1);
		t.must(id, { do: 'endTurn' });
		expect(t.state.seats[id].low).toBe(1);
	});
	it('4 points left, bonus +1, roll 9: 14 points', () => {
		const t = new Table(1, ['a']).begin();
		t.give('a', 4);
		t.dice = [4, 5];
		t.must('a', { do: 'endTurn' });
		expect(t.state.seats.a.power).toBe(14);
	});
	it('First Age, 30 points: race and city leave 0', () => {
		const t = new Table().begin();
		const id = t.turn;
		t.give(id, 30);
		const hex = t.landHexes()[5];
		t.must(id, race(hex));
		t.must(id, {
			do: 'act',
			action: { do: 'commandRace', race: Object.keys(t.state.races)[0], task: 'city', hex, name: 'X' }
		});
		expect(t.state.seats[id].power).toBe(0);
	});
	it('the bonus rises to 3 at most and falls to 0 with more than 5 points', () => {
		const t = new Table(1, ['a']).begin();
		for (const want of [1, 2, 3, 3]) {
			t.give('a', 0);
			t.must('a', { do: 'endTurn' });
			expect(t.state.seats.a.low).toBe(want);
		}
		t.give('a', 6);
		t.must('a', { do: 'endTurn' });
		expect(t.state.seats.a.low).toBe(0);
	});
	it('prices follow the table in every age', () => {
		const s = newGame('x', 'en');
		s.seats.a = { id: 'a' } as any;
		for (let age = 0; age < 3; age++) {
			s.age = age;
			for (const k of costKeys) {
				const a = { createRace: { kind: 'elf' } }[k as string] ?? {};
				const direct = [
					'shapeLand',
					'shapeClimate',
					'createRace',
					'createSubrace',
					'commandRace',
					'commandCity',
					'event',
					'createOrder',
					'commandOrder',
					'createAvatar',
					'commandAvatar',
					'resurrect',
					'catastrophe'
				];
				if (direct.includes(k)) expect(total(cost(s, 'a', { do: k, avatar: 'x', ...a }))).toBe(COSTS[k][age]);
			}
			expect(total(cost(s, 'a', { do: 'createRace', kind: 'troll' }))).toBe([33, 9, 23][age]);
			expect(total(cost(s, 'a', { do: 'shapeLand', size: 19 }))).toBe([12, 20, 32][age]);
			expect(total(cost(s, 'a', { do: 'catastrophe', size: 7 }))).toBe(20);
		}
	});
});

describe('powers', () => {
	it('needs presence, and an avatar provides it for one immortal deed per turn', () => {
		const { t, c, hex } = settled();
		t.until('b');
		t.give('b', 100);
		const wall = { do: 'commandCity', city: c, task: 'build', building: 'wall' };
		expect(t.send('b', { do: 'act', action: wall })).toMatchObject({ code: 'presenceCity' });
		t.must('b', { do: 'act', action: { do: 'createAvatar', name: 'Nhualeth', hex } });
		const v = Object.keys(t.state.avatars)[0];
		const before = t.state.seats.b.power;
		t.must('b', { do: 'act', action: { ...wall, via: v } });
		expect(before - t.state.seats.b.power).toBe(2);
		expect(t.send('b', { do: 'act', action: { ...wall, via: v } })).toMatchObject({ code: 'deedDone' });
		t.must('b', { do: 'act', action: wall });
	});
	it('raises two armies in one turn only with an avatar', () => {
		const { t, c, hex } = settled();
		const army = { do: 'commandCity', city: c, task: 'army', name: 'One' };
		t.must('a', { do: 'act', action: army });
		expect(t.send('a', { do: 'act', action: army })).toMatchObject({ code: 'armyLimit' });
		t.must('a', { do: 'act', action: { do: 'createAvatar', name: 'Saelith', hex } });
		t.must('a', { do: 'act', action: { ...army, name: 'Two', via: Object.keys(t.state.avatars)[0] } });
		expect(alive(t.state.armies)).toHaveLength(2);
	});
	it('shifts alignment once per target and turn', () => {
		const { t, r } = settled();
		const a = { do: 'act', action: { do: 'align', dir: -1, target: { t: 'race', id: r } } };
		t.must('a', a);
		expect(t.send('a', a)).toMatchObject({ code: 'onceTurn' });
		expect(t.state.races[r].align).toBe(-1);
	});
	it('pools points and gives every contributor a sect', () => {
		const t = new Table().begin();
		const [x, y] = t.state.order;
		t.give(x, 12);
		t.give(y, 10);
		t.must(y, { do: 'pledge', to: x, amount: 10 });
		t.must(x, race(t.landHexes()[3], { pool: { [y]: true } }));
		expect([t.state.seats[x].power, t.state.seats[y].power]).toEqual([0, 0]);
		expect(new Set(Object.values(t.state.orders).map((o) => o.by))).toEqual(new Set([x, y]));
	});
	it('blocks forbidden races and terrains', () => {
		const t = new Table();
		t.must('a', { do: 'gm', seat: 'a' });
		t.must('a', { do: 'propose', subject: { k: 'terrain', id: 'forest', on: false } });
		t.begin();
		t.give(t.turn, 90);
		const hex = t.landHexes()[0];
		expect(t.send(t.turn, { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [hex] } })).toMatchObject({
			code: 'terrainForbidden'
		});
		expect(t.send(t.turn, race(hex, { kind: 'undead' }))).toMatchObject({ code: 'kindForbidden' });
	});
	it('asks for a reason where the world would not allow it', () => {
		const { t, r } = settled();
		const sea = t.state.map!.terrain.findIndex((x, i) => x === 'sea' && !t.state.map!.owner[i]);
		const { t: t2 } = { t };
		t2.must('a', { do: 'act', action: { do: 'createSubrace', parent: r, name: 'Y', hex: t.state.races[r].home } });
		const near = neighbours(t.state.map!, t.state.races[r].home)[0];
		t.must('a', { do: 'act', action: { do: 'shapeLand', terrain: 'chasm', hexes: [near] } });
		const city = { do: 'commandRace', race: r, task: 'city', hex: near, name: 'Deep' };
		expect(sea).toBeGreaterThan(-1);
		expect(t.send('a', { do: 'act', action: city })).toMatchObject({ code: 'needReason' });
		t.must('a', { do: 'act', action: { ...city, reason: 'They hang from the walls' } });
	});
});

describe('conflict', () => {
	it('gives the defender a full round before an attack arrives', () => {
		const { t, hex, c } = settled();
		const foe = enemy(t, hex);
		const round = t.state.round;
		t.must('b', {
			do: 'act',
			action: { do: 'commandRace', race: foe.r, task: 'march', army: foe.army, to: hex, attack: true }
		});
		expect(Object.values(t.state.pending)[0].due).toBe(round + 1);
		t.nextRound();
		expect(Object.keys(t.state.pending)).toHaveLength(1);
		while (t.state.stage === 'turns') t.must(t.turn, { do: 'endTurn' });
		// Nobody defends: the city falls without a roll.
		const b = Object.values(t.state.battles)[0];
		expect(b).toMatchObject({ phase: 'choice', winner: 'a', city: c });
		t.must('b', { do: 'decide', battle: b.id, city: 'occupy' });
		expect(t.state.cities[c].race).toBe(foe.r);
		expect(t.state.stage).toBe('turns');
	});
	it('lets the defender win ties and scatters the loser', () => {
		const { t, hex, c } = settled();
		t.must('a', { do: 'act', action: { do: 'commandCity', city: c, task: 'army', name: 'Guard' } });
		const foe = enemy(t, hex);
		t.must('b', {
			do: 'act',
			action: { do: 'commandRace', race: foe.r, task: 'march', army: foe.army, to: hex, attack: true }
		});
		t.nextRound();
		t.until(t.state.order.at(-1)!);
		t.must(t.turn, { do: 'endTurn' });
		const b = Object.values(t.state.battles)[0];
		t.must('b', { do: 'agree', battle: b.id });
		t.dice = [3, 4, 5, 2];
		t.must('a', { do: 'agree', battle: b.id });
		expect(t.state.armies[foe.army].state).toBe('scattered');
	});
	it('fights duels and lets a clear winner decide', () => {
		const { t, hex } = settled([['rules.avatars', true]]);
		const flaw = [{ name: 'Proud', when: { on: 'form', is: 'dragon' } }];
		t.must('a', { do: 'act', action: { do: 'createAvatar', name: 'Hero', hex, weaknesses: flaw } });
		t.until('b');
		t.give('b', 90);
		t.must('b', {
			do: 'act',
			action: {
				do: 'createAvatar',
				name: 'Wyrm',
				hex,
				tier: 'monstrous',
				form: 'dragon',
				weaknesses: [...flaw, ...flaw]
			}
		});
		const [hero, wyrm] = Object.values(t.state.avatars);
		expect(wyrm.level).toBe(4);
		t.must('b', { do: 'act', action: { do: 'commandAvatar', avatar: wyrm.id, task: 'challenge', foe: hero.id } });
		const b = Object.values(t.state.battles)[0];
		expect(b.mods.map((m) => [m.side, m.key, m.value])).toEqual([['d', 'weakness', -1]]);
		// The screens of both players open the duel by this number.
		expect(t.events.find((e) => e.type === 'challenge')!.data.battle).toBe(b.id);
		t.must('a', { do: 'agree', battle: b.id });
		t.dice = [6, 6, 6, 1, 1, 1];
		t.must('b', { do: 'agree', battle: b.id });
		t.must('b', { do: 'decide', battle: b.id, fate: 'slay' });
		expect(t.state.avatars[hero.id].alive).toBe(false);
		expect(t.state.avatars[wyrm.id].level).toBe(5);
		t.until('a');
		t.must('a', { do: 'act', action: { do: 'resurrect', avatar: hero.id } });
		expect(t.state.avatars[hero.id]).toMatchObject({ alive: true, level: 1 });
	});
});

describe('named regions', () => {
	const shape = (t: Table, terrain: string, hexes: number[]) => {
		t.give(t.turn, 60);
		t.must(t.turn, { do: 'act', action: { do: 'shapeLand', terrain, hexes } });
	};
	const names = (t: Table, h: number) =>
		Object.values(t.state.map!.places)
			.filter((p) => p.hexes.includes(h))
			.map((p) => p.name);
	/** A row of six connected hexes of plain land. */
	const row = (t: Table) =>
		t.landHexes().find((h) => h % 12 < 6 && [1, 2, 3, 4, 5].every((n) => t.state.map!.terrain[h + n] === 'grass'))!;

	it('grow with their land, and two that meet both stay', () => {
		const t = new Table().begin();
		const h = row(t);
		shape(t, 'forest', [h]);
		t.must('a', { do: 'place', hexes: [h], name: 'Dimwood' });
		shape(t, 'forest', [h + 1]);
		expect(names(t, h + 1)).toEqual(['Dimwood']);
		shape(t, 'forest', [h + 3, h + 4]);
		expect(names(t, h + 3)).toEqual([]);
		t.must('a', { do: 'place', hexes: nameless(t.state.map!, h + 3), name: 'Farwood' });
		shape(t, 'forest', [h + 2]);
		expect(names(t, h + 2)).toHaveLength(1);
		expect([names(t, h), names(t, h + 4)]).toEqual([['Dimwood'], ['Farwood']]);
		// Land that already has a name cannot get a second one.
		expect(nameless(t.state.map!, h)).toEqual([]);
		expect(t.send('a', { do: 'place', hexes: [h], name: 'Again' })).toMatchObject({ ok: false });
	});
	it('take in what lies behind new land, and lose what becomes something else', () => {
		const t = new Table().begin();
		const h = row(t);
		shape(t, 'forest', [h, h + 1]);
		t.must('a', { do: 'place', hexes: [h, h + 1], name: 'Dimwood' });
		shape(t, 'forest', [h + 3]);
		shape(t, 'forest', [h + 2]);
		expect(names(t, h + 3)).toEqual(['Dimwood']);
		shape(t, 'desert', [h]);
		expect(names(t, h)).toEqual([]);
		// Changed as a whole, the land keeps its name.
		shape(t, 'swamp', [h + 1, h + 2, h + 3]);
		expect(names(t, h + 2)).toEqual(['Dimwood']);
		t.must(t.turn, { do: 'undo' });
		expect(t.state.map!.terrain[h + 2]).toBe('forest');
	});
});
describe('mixed lands', () => {
	const world = (mixed: number | undefined, seed = 5) => {
		const s = new Table().state;
		return generate(s, { ...s.gen, seed, template: 'one', land: 60, mixed });
	};
	it('cover the wanted share and leave the rest of the map alone', () => {
		const [none, old, some, all] = [world(0), world(undefined), world(40), world(100)];
		expect(old).toEqual(none);
		expect(world(40)).toEqual(some);
		const plain = (m: typeof none) => m.terrain.filter((t) => t === 'grass').length;
		expect(1 - plain(some) / plain(none)).toBeCloseTo(0.4, 1);
		expect(plain(all)).toBe(0);
		expect(some.rivers).toEqual(none.rivers);
		for (const m of [some, all])
			m.terrain.forEach((t, i) => none.terrain[i] !== 'grass' && expect(t).toBe(none.terrain[i]));
		expect(new Set(all.terrain).size).toBeGreaterThan(8);
		// Lands lie together instead of being scattered.
		const alone = all.terrain.filter((t, i) => !neighbours(all, i).some((n) => all.terrain[n] === t)).length;
		expect(alone / all.terrain.length).toBeLessThan(0.06);
	});
	it('contain nothing the group has forbidden', () => {
		const s = structuredClone(new Table().state);
		s.lands.terrains.desert = s.lands.terrains.jungle = false;
		const m = generate(s, { ...s.gen, mixed: 100 });
		expect(m.terrain).not.toContain('desert');
		expect(m.terrain).not.toContain('jungle');
	});
});
describe('size of the map', () => {
	const size = (t: Table) => [t.state.settings.map.w, t.state.settings.map.h];
	const join = (t: Table, n: string) => t.must(n, { do: 'join', name: n.toUpperCase() });

	it('grows with every player from the third on', () => {
		const all = [1, 2, 3, 4, 5, 6, 7, 8].map(sizeFor);
		expect(all[0]).toEqual(all[1]);
		for (let i = 2; i < 8; i++) expect(all[i].w * all[i].h).toBeGreaterThan(all[i - 1].w * all[i - 1].h);
		for (const [i, x] of all.entries()) if (i) expect((x.w * x.h) / (i + 1) / 150).toBeCloseTo(1, 1);
	});
	it('follows the players who join, leave or become game master', () => {
		const t = new Table(1, ['a', 'b']);
		expect(size(t)).toEqual([21, 14]);
		join(t, 'c');
		join(t, 'd');
		expect(size(t)).toEqual([30, 20]);
		t.must('a', { do: 'gm', seat: 'a' });
		expect(size(t)).toEqual(Object.values(sizeFor(3)));
		t.must('d', { do: 'leave' });
		expect(size(t)).toEqual([21, 14]);
		expect(replay(t.start, t.events)).toEqual(t.state);
	});
	it('stays as chosen until the group wants it automatic again', () => {
		const t = new Table(1, ['a', 'b']);
		t.must('a', {
			do: 'setting',
			values: [
				['map.w', 45],
				['map.h', 30]
			]
		});
		join(t, 'c');
		expect(size(t)).toEqual([45, 30]);
		t.must('a', { do: 'setting', path: 'map.area', value: 7 });
		expect(t.state.settings.map.auto).toBe(false);
		t.must('a', { do: 'setting', values: [['map.auto', true]] });
		expect(size(t)).toEqual(Object.values(sizeFor(3)));
		// Another setting changes nothing about it.
		t.must('a', { do: 'setting', path: 'map.area', value: 7 });
		expect(t.state.settings.map.auto).toBe(true);
	});
	it('only grows while the group looks at the map, and then asks everyone again', () => {
		const t = new Table();
		for (let i = 0; i < 4; i++) t.must('a', { do: 'advance' });
		expect(t.state.phase).toBe('map');
		t.must('a', { do: 'ready' });
		join(t, 'd');
		expect(size(t)).toEqual([30, 20]);
		expect(t.state.seats.a.ready).toBe(false);
		t.must('a', { do: 'ready' });
		t.must('d', { do: 'leave' });
		expect(size(t)).toEqual([30, 20]);
		expect(t.state.seats.a.ready).toBe(true);
		t.must('a', { do: 'advance' });
		expect(t.state.map!.terrain).toHaveLength(600);
		join(t, 'e');
		join(t, 'f');
		expect(t.state.map!.terrain).toHaveLength(600);
	});
	it('stays the same in worlds and files from before', () => {
		const old = structuredClone(newGame('x', 'en'));
		expect([old.settings.map.w, old.settings.map.h, old.settings.map.auto]).toEqual([45, 30, false]);
		const t = new Table(1, ['a', 'b']);
		t.must('a', { do: 'settings', settings: { map: { w: 60, h: 40, area: 7 } } });
		join(t, 'c');
		expect(size(t)).toEqual([60, 40]);
	});
});
describe('rounds, votes and undo', () => {
	it('moves to the next age by majority after 5 rounds, or by one player after 10', () => {
		const t = new Table().begin();
		for (const id of ['a', 'b']) t.must(id, { do: 'ageWish', on: true });
		for (let i = 0; i < 4; i++) t.nextRound();
		expect(t.state).toMatchObject({ age: 0, ageRound: 5, year: 2000 });
		t.nextRound();
		expect(t.state).toMatchObject({ age: 1, ageRound: 1, year: 2100 });
		for (let i = 0; i < 8; i++) t.nextRound();
		t.must('c', { do: 'ageWish', on: true });
		t.nextRound();
		expect(t.state.age).toBe(1);
		t.nextRound();
		expect(t.state.age).toBe(2);
	});
	it('ends the game after the Third Age and can reopen it', () => {
		const t = new Table(2, ['a']).begin([
			['ages.min.0', 1],
			['ages.min.1', 1],
			['ages.min.2', 1]
		]);
		for (let i = 0; i < 3; i++) {
			t.must('a', { do: 'ageWish', on: true });
			t.must('a', { do: 'endTurn' });
		}
		expect(t.state.phase).toBe('finished');
		t.must('a', { do: 'propose', subject: { k: 'reopen' } });
		expect(t.state.phase).toBe('playing');
	});
	it('undoes the own turn step by step, but not after dice', () => {
		const t = new Table().begin();
		const id = t.turn;
		t.give(id, 20);
		const [x, y] = t.landHexes();
		const before = t.state;
		t.must(id, { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [x] } });
		const between = t.state;
		t.must(id, { do: 'act', action: { do: 'shapeLand', terrain: 'swamp', hexes: [y] } });
		t.must(id, { do: 'undo' });
		expect(t.state).toEqual(between);
		t.must(id, { do: 'undo' });
		expect(t.state).toEqual(before);
		expect(t.send(id, { do: 'undo' })).toMatchObject({ code: 'nothingUndo' });
	});
	it('takes an action back when an objection finds a majority', () => {
		const t = new Table().begin();
		const id = t.turn;
		t.give(id, 20);
		const hex = t.landHexes()[0];
		t.must(id, { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [hex] } });
		const seq = t.events.at(-1)!.cmd;
		const others = ['a', 'b', 'c'].filter((x) => x !== id);
		t.must(others[0], { do: 'propose', subject: { k: 'object', seq, reason: 'palette', entry: null } });
		t.must(others[1], { do: 'vote', vote: Object.keys(t.state.votes)[0], yes: true });
		expect(t.state.map!.terrain[hex]).toBe('grass');
		expect(t.state.seats[id].power).toBe(20);
		expect(Object.keys(t.state.votes)).toHaveLength(0);
	});
	it('keeps players who joined after the point of a rollback', () => {
		const t = new Table().begin();
		const seq = t.events.length + 1;
		t.nextRound();
		t.must('d', { do: 'join', name: 'Late' });
		t.nextRound();
		t.must('a', { do: 'propose', subject: { k: 'rollback', seq, reason: '' } });
		t.must('b', { do: 'vote', vote: Object.keys(t.state.votes)[0], yes: true });
		t.must('c', { do: 'vote', vote: Object.keys(t.state.votes)[0], yes: true });
		expect(t.state.round).toBe(1);
		expect(t.state.seats.d.name).toBe('Late');
		t.nextRound();
		expect(t.state.seats.d.inGame).toBe(true);
	});
	it('keeps in the chronicle who objected and what was taken back', () => {
		const t = new Table().begin();
		const id = t.turn;
		t.give(id, 20);
		const [hex, more] = t.landHexes();
		t.must(id, { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [hex], story: 'Dark.' } });
		const seq = t.events.at(-1)!.cmd;
		t.must(id, { do: 'act', action: { do: 'shapeLand', terrain: 'swamp', hexes: [more] } });
		const others = ['a', 'b', 'c'].filter((x) => x !== id);
		const forged = { type: 'end', seat: id, data: {} };
		t.must(others[0], { do: 'propose', subject: { k: 'object', seq, reason: 'too dark', entry: forged } });
		expect(Object.values(t.state.votes)[0].subject).toMatchObject({ entry: { type: 'land', seat: id } });
		// The same objection with other words is a yes, not a new vote.
		t.must(others[1], { do: 'propose', subject: { k: 'object', seq, reason: 'too many trees' } });
		const undo = t.events.at(-1)!;
		expect(undo).toMatchObject({ type: 'undo', seat: others[0] });
		expect(undo.data).toMatchObject({ reason: 'too dark', steps: 2, what: { type: 'land', seat: id } });
		expect(undo.data.what.data.story).toBeUndefined();
		expect(t.state.map!.terrain[hex]).toBe('grass');
	});
	it('lets the group choose between several proposals on the same matter', () => {
		const t = new Table();
		while (t.state.phase !== 'lands') t.must('a', { do: 'advance' });
		const begin = (seat: string, x: object) => t.must(seat, { do: 'propose', subject: { k: 'default', ...x } });
		const votes = () => Object.values(t.state.votes);
		begin('a', { terrain: 'forest' });
		begin('b', { climate: 'rain' });
		begin('c', { terrain: 'swamp' });
		expect(votes()).toHaveLength(2);
		expect(votes()[0].options).toHaveLength(2);
		// Two of three want the same, whichever way they say so.
		begin('b', { terrain: 'swamp' });
		expect(t.state.lands).toMatchObject({ terrain: 'swamp', climate: 'temperate' });
		t.must('a', { do: 'vote', vote: votes()[0].id, option: -1 });
		expect(t.send('c', { do: 'vote', vote: votes()[0].id, option: 5 })).toMatchObject({ code: 'bad' });
		t.must('c', { do: 'vote', vote: votes()[0].id, option: -1 });
		expect(votes()).toHaveLength(0);
		expect(t.state.lands.climate).toBe('temperate');
	});
	it('tosses the coin for a tie only when somebody asks for it', () => {
		const t = new Table(1, ['a', 'b']);
		while (t.state.phase !== 'lands') t.must('a', { do: 'advance' });
		t.must('a', { do: 'propose', subject: { k: 'default', terrain: 'forest' } });
		t.must('b', { do: 'propose', subject: { k: 'default', terrain: 'swamp' } });
		const [vote] = Object.values(t.state.votes);
		expect(vote.ballots).toEqual({ a: 0, b: 1 });
		t.must('a', { do: 'vote', vote: vote.id, option: 0 });
		expect(t.events.find((e) => e.type === 'voteEnd')!.data).toMatchObject({ yes: true, coin: true });
		expect(['forest', 'swamp']).toContain(t.state.lands.terrain);
	});
	it('gives the world to the most wanted proposal once everyone has chosen', () => {
		const t = new Table(1, ['a', 'b', 'c', 'd', 'e']);
		while (t.state.phase !== 'lands') t.must('a', { do: 'advance' });
		const wish = { a: 'forest', b: 'swamp', c: 'desert', d: 'forest', e: 'hills' };
		for (const [seat, terrain] of Object.entries(wish))
			t.must(seat, { do: 'propose', subject: { k: 'default', terrain } });
		expect(t.state.lands.terrain).toBe('forest');
		expect(t.events.at(-1)!.data).toMatchObject({ yes: true, pro: 2, con: 3, coin: false });
	});
	it('ends the palette when everyone has used up their entries', () => {
		const t = new Table();
		t.must('a', { do: 'setting', path: 'limits.palette', value: 1 });
		t.must('a', { do: 'advance' });
		t.must('a', { do: 'palette', list: 'yes', text: 'Flying islands' });
		t.must('b', { do: 'palette', list: 'yes', text: 'Talking trees' });
		expect(t.state.palette.done).toBe(false);
		t.must('c', { do: 'palette', list: 'no', text: 'Gunpowder' });
		expect(t.state.palette.done).toBe(true);
		const free = new Table();
		free.must('a', { do: 'setting', path: 'limits.palette', value: 0 });
		free.must('a', { do: 'advance' });
		for (let i = 0; i < 15; i++) free.must(['a', 'b', 'c'][i % 3], { do: 'palette', list: 'yes', text: `Wonder ${i}` });
		expect(free.state.palette.done).toBe(false);
	});
	it('lets everyone add a last entry to the palette after the first pass', () => {
		const t = new Table();
		t.must('a', { do: 'advance' });
		t.must('a', { do: 'palette', list: 'yes', text: 'Flying islands' });
		t.must('b', { do: 'palette', pass: true });
		t.must('c', { do: 'palette', list: 'no', text: 'Gunpowder' });
		expect(t.state.palette.done).toBe(false);
		t.must('a', { do: 'palette', pass: true });
		expect(t.state.palette.done).toBe(true);
		t.must('a', { do: 'propose', subject: { k: 'paletteKeep', id: t.state.palette.entries[0].id } });
		t.must('b', { do: 'vote', vote: Object.keys(t.state.votes)[0], yes: false });
		expect(t.state.palette.entries.map((e) => e.text)).toEqual(['Gunpowder']);
	});
	it('goes on when a player leaves on their turn', () => {
		const t = new Table().begin();
		const id = t.turn;
		t.must(id, { do: 'leave' });
		expect(t.turn).not.toBe(id);
		expect(t.state.host).not.toBe(id === 'a' ? 'a' : '');
	});
});

describe('generator and files', () => {
	it('repeats a world exactly and hits the share of land', () => {
		const s = newGame('x', 'en');
		for (const template of ['random', 'one', 'two', 'islands', 'inland'] as const) {
			const g = { ...s.gen, seed: 77, template, land: 40 };
			const m = generate(s, g);
			expect(generate(s, g)).toEqual(m);
			const land = m.terrain.filter((x) => !['sea', 'coast', 'lake'].includes(x)).length / m.terrain.length;
			expect(land).toBeGreaterThan(0.36);
			expect(land).toBeLessThan(0.44);
		}
	});
	it('refuses damaged maps', () => {
		const m = generate(newGame('x', 'en'), newGame('x', 'en').gen);
		expect(readMap(JSON.parse(JSON.stringify(m))).terrain).toEqual(m.terrain);
		expect(() => readMap({ ...m, terrain: m.terrain.slice(1) })).toThrow();
		expect(() => readMap({ ...m, climate: m.climate.map(() => 'hell') })).toThrow();
		expect(() => readMap(null)).toThrow();
	});
});

describe('random games', () => {
	const games = Array.from({ length: 12 }, (_, i) => i + 1);
	it.each(games)('game %i replays to the same state', (seed) => {
		const t = new Table(seed);
		const all = Object.keys(defaults().rules);
		t.begin([...all.map((r) => [`rules.${r}`, seed % 3 !== 0] as [string, unknown]), ['power.start', 40]]);
		const rnd = t.random;
		const pick = <T>(l: T[]): T => l[Math.floor(rnd() * l.length)];
		let done = 0;
		const seen = new Set<string>();
		for (let i = 0; i < 700 && t.state.phase === 'playing'; i++) {
			const s = t.state;
			if (s.stage === 'battles' || (Object.keys(s.battles).length && rnd() < 0.5)) {
				const b = Object.values(s.battles)[0];
				const seat = b.phase === 'choice' ? (b.winner === 'a' ? b.att : b.def) : pick([b.att, b.def]);
				const c =
					b.phase === 'choice'
						? {
								do: 'decide',
								battle: b.id,
								fate: pick(['slay', 'wound', 'spare']),
								city: pick(['occupy', 'ruin', 'erase']),
								destroy: rnd() < 0.3 ? b.losers : []
							}
						: b.phase === 'orders'
							? rnd() < 0.2
								? { do: 'finish', battle: b.id }
								: {
										do: 'orders',
										battle: b.id,
										orders: plan(b.field!, ground(s, b), seat === b.att ? 'a' : 'd', rnd)
									}
							: { do: 'agree', battle: b.id };
				if (!t.send(seat, c).ok) t.must('a', { ...c, force: true, do: c.do });
				continue;
			}
			const id = t.turn;
			const hex = Math.floor(rnd() * s.map!.terrain.length);
			const obj = (table: object) => pick([...Object.keys(table), 'none']);
			const ref = pick([
				{ t: 'race', id: obj(s.races) },
				{ t: 'city', id: obj(s.cities) },
				{ t: 'avatar', id: obj(s.avatars) },
				{ t: 'army', id: obj(s.armies) },
				{ t: 'order', id: obj(s.orders) }
			]);
			const army = obj(s.armies);
			const near = s.armies[army]
				? pick([...neighbours(s.map!, s.armies[army].hex), ...alive(s.cities).map((c) => c.hex)])
				: hex;
			const flaw = [
				{ name: 'x', when: { on: 'attack' } },
				{ name: 'y', when: { on: 'defence' } }
			];
			const n = `N${i}`;
			const action = pick<any>([
				{ do: 'shapeLand', terrain: pick(['forest', 'mountains', 'desert', 'sea']), hexes: area(s.map!, hex, 3) },
				{ do: 'shapeClimate', climate: pick(['fog', 'storm', 'snow']), hexes: area(s.map!, hex, 3) },
				{ do: 'alignLand', dir: pick([1, -1]), hexes: area(s.map!, hex, 7), size: 7 },
				{ do: 'createRace', kind: pick(['elf', 'orc', 'troll']), name: n, hex },
				{ do: 'createSubrace', parent: obj(s.races), name: n, hex: s.races[obj(s.races)]?.home ?? hex },
				{ do: 'commandRace', race: obj(s.races), task: 'city', name: n, hex, reason: 'why' },
				{ do: 'commandRace', race: obj(s.races), task: 'settle', hexes: [hex] },
				{ do: 'commandRace', race: obj(s.races), task: pick(['war', 'alliance', 'peace']), other: obj(s.races) },
				{
					do: 'commandRace',
					race: s.armies[army]?.race,
					task: pick(['march', 'reform']),
					army,
					to: near,
					attack: rnd() < 0.7,
					reason: 'why'
				},
				{ do: 'commandRace', race: s.armies[army]?.race, task: 'march', army, to: near, attack: true, reason: 'why' },
				{
					do: 'commandCity',
					city: obj(s.cities),
					task: pick(['army', 'army', 'build', 'grow', 'artifact']),
					building: 'wall',
					name: n,
					...(rnd() < 0.4 ? { via: obj(s.avatars) } : {})
				},
				{ do: 'advance', target: ref, name: n, military: true, terrain: 'grass' },
				{ do: 'align', target: ref, dir: pick([1, -1]) },
				{
					do: 'event',
					target: ref,
					task: pick(['align', 'mark', 'size', 'artifact', 'other']),
					dir: 1,
					name: n,
					story: 's'
				},
				{ do: 'createOrder', race: obj(s.races), name: n, kind: 'guild' },
				{ do: 'commandOrder', order: obj(s.orders), task: 'other', story: 's' },
				{
					do: 'createAvatar',
					name: n,
					hex,
					tier: pick(['heroic', 'monstrous', 'titanic']),
					weaknesses: flaw,
					race: null
				},
				{
					do: 'commandAvatar',
					avatar: obj(s.avatars),
					task: pick(['move', 'lead', 'challenge', 'take']),
					to: hex,
					army,
					foe: obj(s.avatars),
					artifact: obj(s.artifacts)
				},
				{ do: 'resurrect', avatar: obj(s.avatars) },
				{
					do: 'catastrophe',
					name: n,
					hexes: area(s.map!, hex, 3),
					terrain: 'volcano',
					hits: rnd() < 0.5 ? [{ ...ref, erase: rnd() < 0.4 }] : []
				}
			]);
			if (rnd() < 0.12) t.give(id, 60);
			const before = t.state;
			const r = t.send(id, { do: 'act', action });
			if (r.ok) {
				done++;
				seen.add(action.do + (action.task ?? ''));
				if (rnd() < 0.15 && t.state.undo.length) {
					t.must(id, { do: 'undo' });
					expect(t.state).toEqual({ ...before, turnAt: t.state.turnAt });
				}
			} else expect(before).toBe(t.state);
			for (const v of Object.values(t.state.votes))
				if (rnd() < 0.3) t.must(pick(v.eligible), { do: 'vote', vote: v.id, yes: rnd() < 0.6 });
			if (rnd() < 0.05) t.must(pick(['a', 'b', 'c']), { do: 'ageWish', on: true });
			if (rnd() < 0.02 && i > 50) {
				const starts = t.events.filter((e) => e.seq === e.cmd && e.seq >= t.state.startSeq);
				const r = t.send('a', {
					do: 'propose',
					subject: { k: 'rollback', seq: pick(starts.slice(-10)).seq, reason: '' }
				});
				if (r.ok) t.send('b', { do: 'vote', vote: Object.keys(t.state.votes).at(-1), yes: true });
			}
			if (rnd() < 0.15 && t.state.phase === 'playing' && t.state.stage === 'turns') t.must(t.turn, { do: 'endTurn' });
			for (const p of Object.values(t.state.seats)) expect(p.power).toBeGreaterThanOrEqual(0);
			explain(t.state, 'a');
		}
		expect(done).toBeGreaterThan(60);
		expect(seen.size).toBeGreaterThan(15);
		expect(replay(t.start, t.events)).toEqual(t.state);
		// The public numbers agree with the world, also after much has been taken back.
		const gone = voided(t.events);
		const n = tally(
			t.state,
			t.events.filter((e) => !gone.has(e.seq))
		)!;
		const spent = Object.values(t.state.seats).flatMap((p) => Object.values(p.spent));
		expect(n.sums.power).toBe(spent.reduce((a, b) => a + b, 0));
		expect(n.sums.falls - n.sums.returns).toBe(Object.values(t.state.avatars).filter((v) => !v.alive).length);
	});
});
