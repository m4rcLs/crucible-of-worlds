import { describe, expect, it } from 'vitest';
import * as F from './field.ts';
import { seeded } from './generator.ts';
import { alive, armySize, cityAt, cost, total } from './index.ts';
import { neighbours } from './hex.ts';
import { Table } from './testing/table.ts';
import type { Action, Battle } from './types.ts';

const flat = (o: Partial<F.Ground> = {}): F.Ground => ({
	rough: false,
	uphill: false,
	cover: false,
	wall: false,
	dim: false,
	heart: { a: 0, d: 0 },
	heroes: {},
	duels: {},
	...o
});
const field = (a: F.Troops, d: F.Troops, hero: [string | null, string | null] = [null, null]): F.Field => ({
	round: 1,
	max: 6,
	first: 'a',
	units: [
		...F.muster('a', [{ id: 'a', troops: a, hero: hero[0] }]),
		...F.muster('d', [{ id: 'd', troops: d, hero: hero[1] }])
	],
	given: { a: 0, d: 0 },
	quick: { a: false, d: false }
});
const dice = (seed: number) => {
	const rnd = seeded(seed);
	return { rnd, d6: () => 1 + Math.floor(rnd() * 6) };
};
const know = (...names: string[]) =>
	F.unlocked(names.map((name) => ({ name, military: true, sea: false, terrain: null })));

describe('troops', () => {
	it('come from what a people has learned, in both languages', () => {
		expect(know()).toEqual(['light']);
		expect(know('Bogenbau', 'Bronze')).toEqual(['light', 'archers', 'medium']);
		expect(know('Horse breeding')).toEqual(['light', 'lightRiders']);
		expect(know('Reitkunst', 'Steel', 'Phalanx')).toEqual(['light', 'heavy', 'polearms', 'lightRiders', 'heavyRiders']);
		// The player's own word counts more than the name.
		expect(
			F.unlocked([{ name: 'Song of the Sky', military: true, sea: false, terrain: null, drill: 'horses' }])
		).toContain('lightRiders');
	});
	it('are suggested so that they are always allowed', () => {
		const drills = ['Bow', 'Bronze', 'Steel', 'Pikes', 'Horses'];
		for (let mask = 0; mask < 32; mask++) {
			const known = know(...drills.filter((_, i) => mask & (1 << i)));
			for (let size = 12; size <= 28; size++) {
				const x = F.suggestTroops(size, known);
				expect(F.badTroops(size, known, x), `${size} ${known} ${JSON.stringify(x)}`).toBeNull();
			}
		}
	});
	it('are suggested so that every size makes use of what is known', () => {
		expect(F.suggestTroops(12, know('Bow', 'Bronze'))).toEqual({ archers: 4, medium: 8 });
		for (let size = 12; size <= 28; size++) {
			for (const [x, t] of [
				['Bow', 'archers'],
				['Bronze', 'medium'],
				['Steel', 'heavy'],
				['Pikes', 'polearms'],
				['Horses', 'lightRiders']
			] as const)
				expect(F.suggestTroops(size, know(x))[t], `${size} ${x}`).toBeGreaterThanOrEqual(4);
		}
	});
	it('have to keep to number, group size and shares', () => {
		const all = know('Bow', 'Bronze', 'Steel', 'Pikes', 'Horses');
		expect(F.badTroops(16, all, { light: 12 })).toBe('troopsSum');
		expect(F.badTroops(16, all, { light: 13, archers: 3 })).toBe('troopsLeast');
		expect(F.badTroops(16, all, { light: 7, archers: 9 })).toBe('troopsShare');
		expect(F.badTroops(20, all, { light: 10, riders: 5, lightRiders: 5 })).toBe('troopsShare');
		expect(F.badTroops(16, know(), { light: 8, archers: 8 })).toBe('troopsLeast');
	});
});

describe('a round of battle', () => {
	it('applies the orders of both sides at the same moment', () => {
		const f = field({ medium: 12 }, { medium: 12 });
		const r = F.fight(
			f,
			flat(),
			{ a_medium: { do: 'charge', at: 'd_medium' }, d_medium: { do: 'charge', at: 'a_medium' } },
			() => 6
		);
		expect(r.field.units.every((u) => u.n === 0 && u.how === 'fallen')).toBe(true);
	});
	it('does not change the state it is given', () => {
		const f = field({ medium: 8, archers: 8 }, { light: 16 });
		const before = JSON.stringify(f);
		const { rnd, d6 } = dice(3);
		F.playOut(f, flat(), rnd, d6);
		expect(JSON.stringify(f)).toBe(before);
	});
	it('never lets anyone charge uphill, or anybody in rough land', () => {
		const f = field({ light: 12 }, { light: 12 });
		expect(F.choices(f, flat(), f.units[0])).toContain('charge');
		expect(F.choices(f, flat({ uphill: true }), f.units[0])).not.toContain('charge');
		expect(F.choices(f, flat({ uphill: true }), f.units[1])).toContain('charge');
		expect(F.choices(f, flat({ rough: true }), f.units[1])).not.toContain('charge');
	});
	it('turns impossible orders into holding the ground', () => {
		const f = field({ light: 8, medium: 8 }, { light: 12 });
		const read = (x: unknown) => F.clean(f, flat(), 'a', x);
		const hold = { a_light: { do: 'hold' }, a_medium: { do: 'hold' } };
		expect(read(null)).toEqual(hold);
		expect(read({ a_light: { do: 'shoot', at: 'd_light' }, a_medium: { do: 'charge', at: 'a_light' } })).toEqual(hold);
		expect(read({ a_light: { do: 'charge', at: 'nobody' }, d_light: { do: 'withdraw' } })).toEqual(hold);
		expect(read({ a_light: { do: 'charge', at: 'd_light', hero: 'strike', foe: 'd_light' } }).a_light).toEqual({
			do: 'charge',
			at: 'd_light'
		});
	});
	it('puts a guard between an attacker and its target', () => {
		const f = field({ medium: 12 }, { archers: 8, polearms: 8 });
		const { report } = F.fight(
			f,
			flat(),
			{
				a_medium: { do: 'charge', at: 'd_archers' },
				d_polearms: { do: 'guard', at: 'd_archers' },
				d_archers: { do: 'shoot', at: 'a_medium' }
			},
			dice(1).d6
		);
		expect(report.lines.find((l) => l.u === 'a_medium')!.note).toBe('guarded');
		expect(report.lines.find((l) => l.u === 'd_archers')!.lost).toBe(0);
	});
	it('lets a hero win a duel and strike units', () => {
		const hero = (id: string, level: number): F.Hero => ({
			id,
			name: id,
			level,
			dice: level,
			breath: false,
			fear: false
		});
		const g = flat({ heroes: { h: hero('h', 6), k: hero('k', 2) }, duels: { 'h:k': [1, 0] } });
		const f = field({ medium: 12 }, { medium: 12 }, ['h', 'k']);
		const duel = F.fight(f, g, { a_medium: { do: 'hold', hero: 'duel', foe: 'd_medium' } }, () => 3);
		expect(duel.report.heroes[0]).toMatchObject({ hero: 'h', at: 'k', won: true, margin: 5 });
		expect(duel.field.units.map((u) => u.hero)).toEqual(['h', null]);
		const blow = F.fight(f, g, { a_medium: { do: 'hold', hero: 'strike', foe: 'd_medium' } }, () => 5);
		expect(blow.report.heroes[0]).toMatchObject({ do: 'strike', hits: 6 });
	});
	it('gives back half of the fallen, but no prisoners', () => {
		const f = field({ medium: 12, light: 8 }, { light: 12 });
		f.units[0].n = 5;
		Object.assign(f.units[1], { n: 6, state: 'out', how: 'taken' });
		expect(F.survivors(f, 'a')).toEqual({ medium: 9 });
	});
});

describe('simulated battles', () => {
	const chance = (a: F.Troops, d: F.Troops, g = flat(), hero: [string | null, string | null] = [null, null]) => {
		const { rnd, d6 } = dice(7);
		let won = 0;
		for (let i = 0; i < 600; i++) {
			const f = { ...field(a, d, hero), first: i % 2 ? 'a' : 'd' } as F.Field;
			const r = F.playOut(f, g, rnd, d6);
			expect(r.reports.length).toBeLessThanOrEqual(6);
			if (r.winner === 'a') won++;
		}
		return won / 600;
	};
	const mixed = F.suggestTroops(16, know('Bow', 'Bronze'));
	it('are open between equals', () => {
		for (const x of [{ light: 16 }, mixed, F.suggestTroops(16, know('Bow', 'Bronze', 'Steel', 'Pikes', 'Horses'))]) {
			const n = chance(x, x);
			expect(n).toBeGreaterThan(0.38);
			expect(n).toBeLessThan(0.62);
		}
	});
	it('reward numbers, knowledge, walls and heroes, but leave the weaker side a chance', () => {
		const even = chance(mixed, mixed);
		const more = chance(F.suggestTroops(20, know('Bow', 'Bronze')), mixed);
		expect(more).toBeGreaterThan(even + 0.15);
		expect(more).toBeLessThan(0.95);
		const wise = chance(mixed, { light: 16 });
		expect(wise).toBeGreaterThan(0.75);
		expect(wise).toBeLessThan(0.99);
		const wall = chance(mixed, mixed, flat({ wall: true }));
		expect(wall).toBeLessThan(even - 0.15);
		expect(wall).toBeGreaterThan(0.08);
		const h: F.Hero = { id: 'h', name: 'h', level: 6, dice: 6, breath: false, fear: false };
		expect(chance(mixed, mixed, flat({ heroes: { h } }), ['h', null])).toBeGreaterThan(even + 0.05);
		const wyrm = chance(mixed, mixed, flat({ heroes: { h: { ...h, breath: true, fear: true } } }), ['h', null]);
		expect(wyrm).toBeLessThan(0.97);
	});
	it('have no order that is always best', () => {
		const orders = ['charge', 'flank', 'hold'] as const;
		const score = (x: string, y: string) => {
			const { d6 } = dice(11);
			let n = 0;
			for (let i = 0; i < 1500; i++) {
				const f = { ...field({ medium: 12 }, { medium: 12 }), first: i % 2 ? 'a' : 'd' } as F.Field;
				const r = F.fight(
					f,
					flat(),
					{ a_medium: { do: x, at: 'd_medium' }, d_medium: { do: y, at: 'a_medium' } } as F.Orders,
					d6
				);
				n += r.report.lines[0].hits - r.report.lines[1].hits;
			}
			return n / 1500;
		};
		// Going round beats those who stand, and those who charge catch whoever goes round.
		expect(score('flank', 'hold')).toBeGreaterThan(1);
		expect(score('charge', 'flank')).toBeGreaterThan(0.3);
		expect(orders.every((x) => Math.abs(score(x, x)) < 0.4)).toBe(true);
	});
	it('are estimated before the orders are given', () => {
		const f = field(mixed, { light: 16 });
		const { rnd } = dice(5);
		const x = F.estimate(f, flat(), 'a', { a_medium: { do: 'charge', at: 'd_light' } }, 'a_medium', rnd);
		const y = F.estimate(f, flat(), 'a', { a_medium: { do: 'hold' } }, 'a_medium', rnd);
		expect(x.hits).toBeGreaterThan(y.hits);
		expect(x.lost).toBeGreaterThan(0);
		const far = F.outlook(f, flat(), rnd);
		expect(far).toBeGreaterThan(0.6);
	});
});

/** Two peoples next to each other, each with a city and an army; b attacks a. */
function campaign(more: [string, unknown][] = [], guard = true) {
	const t = new Table(4, ['a', 'b']);
	t.begin([['power.start', 400], ['rules.orders', true], ['ages.min.0', 90], ...more]);
	const land = t.landHexes();
	const hex = land.find((h) => neighbours(t.state.map!, h).filter((n) => land.includes(n)).length >= 5)!;
	const near = neighbours(t.state.map!, hex).find((h) => land.includes(h))!;
	const act = (seat: string, action: Action) => t.must(seat, { do: 'act', action });
	const people = (seat: string, kind: string, at: number) => {
		t.until(seat);
		act(seat, { do: 'createRace', kind, name: `${kind} folk`, hex: at });
		const race = Object.values(t.state.races).at(-1)!.id;
		act(seat, { do: 'commandRace', race, task: 'city', name: `${kind} town`, hex: at, reason: 'near' });
		return { race, city: cityAt(t.state, at)!.id };
	};
	const A = people('a', 'elf', hex);
	const B = people('b', 'orc', near);
	const army = (seat: string, city: string, name: string, o: object = {}) => {
		t.until(seat);
		act(seat, { do: 'commandCity', city, task: 'army', name, ...o });
		return Object.values(t.state.armies).at(-1)!.id;
	};
	const home = guard ? army('a', A.city, 'Guard') : '';
	const host = army('b', B.city, 'Host');
	const attack = () => {
		t.until('b');
		act('b', { do: 'commandRace', race: B.race, task: 'march', army: host, to: hex, attack: true });
		while (!Object.keys(t.state.battles).length) t.must(t.turn, { do: 'endTurn' });
		return Object.values(t.state.battles)[0];
	};
	return { t, hex, near, A, B, home, host, act, army, attack };
}
const now = (t: Table): Battle | undefined => Object.values(t.state.battles)[0];

describe('battles with orders in the world', () => {
	it('switch on different sizes of cities', () => {
		const t = new Table(1);
		t.must('a', { do: 'setting', path: 'rules.orders', value: true });
		expect(t.state.settings.rules.citySize).toBe(true);
		t.must('a', { do: 'setting', path: 'battle.rounds', value: 9 });
		expect(t.state.settings.battle.rounds).toBe(6);
	});
	it('wait for both sides and tell nobody what was ordered', () => {
		const c = campaign();
		const b = c.attack();
		expect(b).toMatchObject({ kind: 'field', phase: 'orders', att: 'b', def: 'a' });
		const from = c.t.events.length;
		c.t.must('b', {
			do: 'orders',
			battle: b.id,
			orders: { [`${c.host}_light`]: { do: 'flank', at: `${c.home}_light` } }
		});
		expect(now(c.t)!.field).toMatchObject({ round: 1, given: { a: from + 1, d: 0 } });
		expect(JSON.stringify([c.t.events.slice(from), c.t.state.battles])).not.toContain('flank');
		expect(c.t.send('c', { do: 'orders', battle: b.id, orders: {} }).ok).toBe(false);
		c.t.must('a', { do: 'orders', battle: b.id, orders: {} });
		const e = c.t.events.findLast((x) => x.type === 'field')!;
		expect(e.dice).toBe(true);
		expect(e.data.rounds[0].lines.map((l: F.Line) => l.do)).toEqual(['flank', 'hold']);
		if (now(c.t)?.phase === 'orders') expect(now(c.t)!.field).toMatchObject({ round: 2, given: { a: 0, d: 0 } });
	});
	it('end with losses, a scattered loser and a choice for the winner', () => {
		const c = campaign();
		const b = c.attack();
		c.t.must('a', { do: 'finish', battle: b.id });
		expect(now(c.t)!.phase).toBe('orders');
		c.t.must('b', { do: 'finish', battle: b.id });
		const s = c.t.state;
		const e = c.t.events.findLast((x) => x.type === 'field')!;
		expect(e.data.rounds.length).toBeGreaterThan(0);
		const sizes = [c.home, c.host].map((x) => F.count(s.armies[x].troops!));
		expect(Math.min(...sizes)).toBeLessThan(12);
		const done = now(c.t);
		if (done) expect(done.phase).toBe('choice');
		expect([c.home, c.host].filter((x) => s.armies[x].state === 'scattered')).toHaveLength(1);
		if (done) c.t.must(done.winner === 'a' ? 'b' : 'a', { do: 'decide', battle: done.id, city: 'occupy' });
		expect(c.t.state.stage).toBe('turns');
	});
	it('can be over at once', () => {
		const c = campaign([['battle.rounds', 0]]);
		c.t.until('b');
		c.act('b', { do: 'commandRace', race: c.B.race, task: 'march', army: c.host, to: c.hex, attack: true });
		while (!c.t.events.some((e) => e.type === 'field')) c.t.must(c.t.turn, { do: 'endTurn' });
		expect(now(c.t)?.phase ?? 'choice').toBe('choice');
	});
	it('go on without a player who is absent or leaves', () => {
		const c = campaign();
		let b = c.attack();
		c.t.must('b', { do: 'orders', battle: b.id, orders: {} });
		// The host commands the defenders here, so the attacker cannot pass over them.
		expect(c.t.send('b', { do: 'orders', battle: b.id, force: true }).ok).toBe(false);
		c.t.must('a', { do: 'orders', battle: b.id, force: true });
		expect(c.t.events.some((e) => e.type === 'ordersForced')).toBe(true);
		b = now(c.t)!;
		expect(b.field!.round).toBe(2);
		c.t.must('b', { do: 'orders', battle: b.id, orders: {} });
		c.t.must('a', { do: 'leave' });
		expect(now(c.t)?.field?.round ?? 3).toBeGreaterThan(2);
		let n = 0;
		while (now(c.t)?.phase === 'orders' && n++ < 8)
			c.t.must('b', {
				do: 'orders',
				battle: b.id,
				orders: { [`${c.host}_light`]: { do: 'charge', at: `${c.home}_light` } }
			});
		expect(now(c.t)?.phase ?? 'choice').toBe('choice');
	});
	it('let an army that withdraws keep its order', () => {
		const c = campaign();
		const b = c.attack();
		c.t.must('b', { do: 'orders', battle: b.id, orders: {} });
		c.t.must('a', { do: 'orders', battle: b.id, orders: { [`${c.home}_light`]: { do: 'withdraw' } } });
		const m = c.t.state.armies[c.home];
		expect(m.state).toBe('ready');
		expect(m.hex).not.toBe(c.hex);
		expect(now(c.t)).toMatchObject({ phase: 'choice', winner: 'a', losers: [], city: c.A.city });
	});
	it('let both sides settle the reasons before the first orders', () => {
		const c = campaign();
		const b = c.attack();
		c.t.must('b', { do: 'orders', battle: b.id, orders: {} });
		c.t.must('a', { do: 'bonus', battle: b.id, add: { side: 'd', value: 2, note: 'Traps' } });
		expect(now(c.t)!.field!.given).toEqual({ a: 0, d: 0 });
		for (const x of ['a', 'b']) c.t.must(x, { do: 'orders', battle: b.id, orders: {} });
		expect(c.t.send('a', { do: 'bonus', battle: b.id, mod: 0 }).ok).toBe(false);
	});
	it('fill the ranks again in a city of the people, for half the price', () => {
		const c = campaign();
		const e = { do: 'commandCity', city: c.A.city, task: 'reform', army: c.home };
		c.t.until('a');
		expect(c.t.send('a', { do: 'act', action: e })).toMatchObject({ ok: false, code: 'notNeeded' });
		const b = c.attack();
		for (const x of ['a', 'b']) c.t.must(x, { do: 'finish', battle: b.id });
		const x = now(c.t);
		if (x) c.t.must(x.winner === 'a' ? 'b' : 'a', { do: 'decide', battle: x.id, city: 'leave' });
		const s = c.t.state;
		const lost = [c.home, c.host].find((m) => s.armies[m].state === 'scattered')!;
		const [seat, city] = lost === c.home ? ['a', c.A.city] : ['b', c.B.city];
		c.t.until(seat);
		const action = { do: 'commandCity', city, task: 'reform', army: lost };
		expect(total(cost(c.t.state, seat, action))).toBe(
			Math.ceil(total(cost(c.t.state, seat, { ...action, task: 'grow' })) / 2)
		);
		c.t.must(seat, { do: 'act', action });
		expect(c.t.state.armies[lost]).toMatchObject({ state: 'ready' });
		expect(F.count(c.t.state.armies[lost].troops!)).toBe(armySize(c.t.state.cities[city]));
	});
	it('have armies as large as their city and its military buildings allow', () => {
		const c = campaign();
		const size = (level: number, ...kinds: string[]) =>
			armySize({ ...c.t.state.cities[c.A.city], level, buildings: kinds.map((kind) => ({ kind, name: '' })) as never });
		expect([1, 2, 3, 4].map((x) => size(x))).toEqual([12, 16, 20, 24]);
		expect(size(1, 'forge', 'market')).toBe(14);
		expect(size(4, 'barracks', 'forge', 'academy')).toBe(28);
	});
	it('check the troops a player wants', () => {
		const c = campaign([['limits.armies', 5]]);
		c.t.until('a');
		c.act('a', {
			do: 'advance',
			target: { t: 'race', id: c.A.race },
			name: 'Moonsong',
			military: true,
			drill: 'archers'
		});
		const raise = (troops: object) =>
			c.t.send('a', { do: 'act', action: { do: 'commandCity', city: c.A.city, task: 'army', name: 'Two', troops } });
		expect(raise({ light: 4, archers: 8 })).toMatchObject({ ok: false, code: 'troopsShare' });
		expect(raise({ light: 8, archers: 4 }).ok).toBe(true);
		expect(alive(c.t.state.armies).at(-1)!.troops).toEqual({ light: 8, archers: 4 });
	});
	it('take heroes along and wound them in a lost duel', () => {
		const c = campaign([['rules.avatars', true]]);
		const flaw = [
			{ name: 'x', when: { on: 'form', is: 'spider' } },
			{ name: 'y', when: { on: 'form', is: 'spider' } }
		];
		const hero = (seat: string, name: string, at: number, army: string, o: object = {}) => {
			c.t.until(seat);
			c.act(seat, { do: 'createAvatar', name, hex: at, weaknesses: flaw, ...o });
			const id = Object.values(c.t.state.avatars).at(-1)!.id;
			c.act(seat, { do: 'commandAvatar', avatar: id, task: 'lead', army });
			return id;
		};
		const h = hero('a', 'Ada', c.hex, c.home);
		const k = hero('b', 'Bor', c.near, c.host, { tier: 'monstrous', form: 'dragon' });
		const b = c.attack();
		expect(b.field!.units.map((u) => u.hero)).toEqual([k, h]);
		const level = c.t.state.avatars[k].level;
		c.t.must('b', {
			do: 'orders',
			battle: b.id,
			orders: { [`${c.host}_light`]: { do: 'hold', hero: 'duel', foe: `${c.home}_light` } }
		});
		c.t.dice = [6, 6, 6, 1, 1, 1];
		c.t.must('a', { do: 'orders', battle: b.id, orders: {} });
		expect(c.t.state.avatars[h].marks.filter((m) => !m.good)).toHaveLength(1);
		expect(c.t.state.armies[c.home].leader).toBeNull();
		expect(c.t.state.avatars[k].level).toBe(level + 1);
	});
});
