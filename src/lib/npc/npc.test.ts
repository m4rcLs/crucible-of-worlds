import { describe, expect, test } from 'vitest';
import { tempers, type Harshness } from '#lib/engine/catalog.ts';
import { acting, alive, npcs, people, replay } from '#lib/engine/index.ts';
import { Table } from '#lib/engine/testing/table.ts';
import { known } from '#lib/i18n.ts';
import { next } from './mind.ts';
import { VOICES } from './tempers.ts';
import { playNpcs, watched, whole } from './testing.ts';

/** One NPC god, two people, and it is the turn of the first of them. */
function trio(seed = 3) {
	const t = new Table(seed, ['a', 'b']);
	t.must('a', { do: 'npc', temper: 'shaper', name: 'Gor' });
	t.begin([['power.start', 40]]);
	return { t, id: npcs(t.state)[0].id };
}
/** Ends the turns of people until the NPC god may act. */
function untilNpc(t: Table) {
	for (let i = 0; !next(t.state); i++) {
		if (i > 9) throw new Error('never');
		t.must(acting(t.state)[0], { do: 'endTurn' });
	}
}

describe('seats of NPC gods', () => {
	test('are for host and game master to add, up to three, and nobody waits for them', () => {
		const t = new Table(1, ['a', 'b']);
		expect(t.send('b', { do: 'npc', name: 'Gor' })).toMatchObject({ ok: false });
		for (const name of ['Gor', 'Mira', 'Pell']) t.must('a', { do: 'npc', name });
		expect(t.send('a', { do: 'npc', name: 'Odd' })).toMatchObject({ ok: false, code: 'npcMany' });
		expect(npcs(t.state).every((p) => tempers.includes(p.npc!.temper))).toBe(true);
		expect(t.send('a', { do: 'host', seat: npcs(t.state)[0].id })).toMatchObject({ ok: false });
		expect(t.send('a', { do: 'gm', seat: npcs(t.state)[0].id })).toMatchObject({ ok: false });
		t.must('a', { do: 'ready', on: true });
		t.must('b', { do: 'ready', on: true });
		expect(t.state.phase).toBe('palette');
		expect(t.state.palette.order).toEqual(['a', 'b']);
	});

	test('continue with what a player has left, until that player returns', () => {
		const t = new Table(2, ['a', 'b']).begin([['power.start', 40]]);
		t.until('b');
		const land = t.landHexes()[0];
		t.must('b', { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [land], size: 3 } });
		t.must('b', { do: 'leave' });
		const { power } = t.state.seats.b;
		t.must('a', { do: 'npc', seat: 'b', name: 'Mira', temper: 'mother' });
		expect(t.state.seats.b).toMatchObject({ name: 'Mira', power, removed: false, npc: { temper: 'mother' } });
		expect(t.state.map!.shaped[land]).toBe('b');
		t.nextRound();
		playNpcs(t);
		t.must('b', { do: 'takeOver', seat: 'b', name: 'Ben' });
		expect(t.state.seats.b.npc).toBeUndefined();
		expect(people(t.state)).toHaveLength(2);
	});

	test('are not asked in votes, and the host takes back their deeds alone', () => {
		const { t, id } = trio();
		untilNpc(t);
		const round = t.state.round;
		const before = structuredClone(t.state.map);
		playNpcs(t);
		const deed = t.events.find((e) => e.seat === id && typeof e.data.paid === 'number')!;
		expect(t.state.map).not.toEqual(before);
		if (t.state.round === round) {
			t.must('a', { do: 'propose', subject: { k: 'object', seq: deed.cmd, reason: 'too steep' } });
			expect(Object.values(t.state.votes)).toEqual([]);
			expect(t.state.map).toEqual(before);
		}
		// Anyone else needs the group.
		untilNpc(t);
		playNpcs(t);
		const last = t.events.findLast((e) => e.seat === id && typeof e.data.paid === 'number')!;
		t.must('b', { do: 'propose', subject: { k: 'object', seq: last.cmd, reason: '' } });
		const [vote] = Object.values(t.state.votes);
		expect(vote.eligible).toEqual(['a', 'b']);
	});

	test('cannot be given power, and only they may give a reason as a key', () => {
		const { t, id } = trio();
		expect(t.send('a', { do: 'pledge', to: id, amount: 1 })).toMatchObject({ ok: false });
		t.until('a');
		const action = { do: 'shapeLand', terrain: 'forest', hexes: [t.landHexes()[0]], size: 3, say: 'any_land' };
		t.must('a', { do: 'act', action });
		expect(t.events.findLast((e) => e.type === 'land')!.data.say).toBeUndefined();
	});
});

describe('what NPC gods do', () => {
	test.each(tempers)('a whole world with the %s keeps to the rules', (temper) => {
		const i = tempers.indexOf(temper);
		const rules = ['citySize', 'avatars', 'gods', 'goals', ...(i % 2 ? ['orders'] : [])];
		const t = whole(
			watched(
				40 + i,
				[temper, tempers[(i + 1) % 6]],
				[...rules.map((k): [string, unknown] => [`rules.${k}`, true]), ['turns.together', i > 3]]
			),
			4
		);
		expect(t.state.phase).toBe('finished');
		expect(alive(t.state.races).length).toBeGreaterThan(0);
		for (const p of npcs(t.state)) expect(p.power).toBeGreaterThanOrEqual(0);
		const said = t.events.flatMap((e) => (e.data.say ? [e.data.say as string] : []));
		expect(said.length).toBeGreaterThan(5);
		expect(said.filter((k) => !known(`npc_say_${k}`))).toEqual([]);
		// Nothing of its thinking is needed to build the world again.
		expect(replay(t.start, t.events)).toEqual(t.state);
	});

	/** Ann has a people with a city next to three hostile gods. */
	function neighbours(harsh: Harshness, seed: number, more: [string, unknown][] = []) {
		const t = watched(
			seed,
			['warlord', 'tempter', 'trickster'],
			[['ages.min.0', 1], ['rules.avatars', true], ...more],
			harsh
		);
		t.give('a', 200);
		playNpcs(t);
		const free = t.landHexes().filter((h) => !t.state.map!.owner[h]);
		const hex = free[Math.floor(free.length / 2)];
		t.must('a', { do: 'act', action: { do: 'createRace', kind: 'human', name: 'Annfolk', hex, align: 0 } });
		const race = alive(t.state.races).find((x) => x.creators.includes('a'))!.id;
		t.must('a', { do: 'act', action: { do: 'commandRace', race, task: 'city', hex, name: 'Annburg' } });
		whole(t, 5);
		const mine = (e: (typeof t.events)[number]) => e.seat !== 'a' && e.seat && t.state.seats[e.seat].npc;
		const against = t.events.filter((e) => mine(e) && (e.data.ref?.id === race || e.data.to === race));
		return { t, race, against };
	}
	const seeds = [1, 2, 3, 4, 5, 6];

	test('gentle gods leave the peoples of players in peace', () => {
		for (const seed of seeds) {
			const { t, race, against } = neighbours('gentle', seed);
			expect(against.filter((e) => e.type === 'war')).toEqual([]);
			expect(against.filter((e) => e.type === 'align' && e.data.dir < 0)).toEqual([]);
			expect(t.state.races[race]).toMatchObject({ gone: false, align: 0 });
			expect(alive(t.state.cities).find((c) => c.name === 'Annburg')?.race).toBe(race);
		}
	});
	test('they answer omens, and gentle ones never send a bad one to the peoples of players', () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			const { t, race } = neighbours('gentle', seed, [['turns.director', 'gambler']]);
			for (const e of t.events.filter((e) => e.seat && e.type.startsWith('omen'))) {
				kinds.add(e.type);
				if (e.type !== 'omenMove' || e.data.mood >= 0) continue;
				expect(e.data.ref?.id).not.toBe(race);
				expect(e.data.name).not.toBe('Annburg');
			}
			// They answer at most once a round.
			const rounds = t.events.filter((e) => e.seat && /^omen(Give|Averted|Move|Use)$/.test(e.type));
			expect(new Set(rounds.map((e) => `${e.seat} ${e.round}`)).size).toBe(rounds.length);
		}
		for (const k of ['omenAverted', 'omenMove', 'omenUse']) expect(kinds).toContain(k);
	});
	/** Attacks on Ann's city, and whether a people of the attacker was at war with hers. */
	function attacks(harsh: Harshness) {
		return seeds.flatMap((seed) => {
			const { t, race } = neighbours(harsh, seed);
			const city = Object.values(t.state.cities).find((c) => c.name === 'Annburg')!.hex;
			const wars = new Set<string>();
			const out: boolean[] = [];
			for (const e of t.events) {
				if (e.type === 'war' || e.type === 'peace')
					for (const id of [e.data.ref.id, e.data.to]) {
						const other = id === race ? null : id;
						if (other && [e.data.ref.id, e.data.to].includes(race)) wars[e.type === 'war' ? 'add' : 'delete'](other);
					}
				if (e.type === 'declare' && e.seat !== 'a' && e.data.hex === city)
					out.push([...wars].some((id) => t.state.races[id].creators.includes(e.seat!)));
			}
			return out;
		});
	}
	test('normal gods attack only after a declared war, merciless ones at once', () => {
		const normal = attacks('normal');
		expect(normal.length).toBeGreaterThan(0);
		expect(normal.every(Boolean)).toBe(true);
		expect(attacks('merciless').some((x) => !x)).toBe(true);
	});
});

test('every reason has a text, from every temperament and in general', () => {
	const keys = ['any', ...tempers].flatMap((k) => VOICES.map((v) => `npc_say_${k}_${v}`));
	expect(keys.filter((k) => !known(k))).toEqual([]);
});

test('an old people that still has descendants is taken up by an NPC god', () => {
	const from = new Table(5).begin([
		['map.w', 24],
		['map.h', 16]
	]);
	const land = from.landHexes();
	const t = new Table(5, ['a']);
	t.must('a', { do: 'npc', temper: 'mother', name: 'Mira' });
	t.must('a', {
		do: 'before',
		name: 'Old',
		map: from.state.map,
		things: ['Aerindi', 'Vorun', 'Selka'].map((name, i) => ({
			t: 'race',
			name,
			kind: 'elf',
			style: 'elven',
			hex: land[i * 9]
		}))
	});
	for (const x of Object.values(t.state.before!.things)) t.must('a', { do: 'relic', id: x.id, fate: 'lives' });
	while (t.state.phase !== 'playing') t.must('a', { do: 'advance' });
	whole(t, 5);
	expect(Object.values(t.state.races).filter((x) => x.from).length).toBeGreaterThan(0);
	expect(replay(t.start, t.events)).toEqual(t.state);
});
