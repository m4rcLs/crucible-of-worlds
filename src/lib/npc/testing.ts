import type { Harshness, Temper } from '#lib/engine/catalog.ts';
import { acting, godOf, choosing, people, voided } from '#lib/engine/index.ts';
import { Table } from '#lib/engine/testing/table.ts';
import { next, think } from './mind.ts';

/** Does for NPC gods what the server does. Returns how many steps they took. */
export function playNpcs(t: Table, most = 2000): number {
	for (let n = 0; ; n++) {
		const me = next(t.state);
		if (!me) return n;
		if (n >= most) throw new Error('The NPC gods never finish');
		const gone = voided(t.events);
		const command = think({
			s: t.state,
			me,
			random: t.random,
			log: t.events.filter((e) => !gone.has(e.seq)),
			refused: new Set(
				t.events.filter((e) => e.seat === me && gone.has(e.seq) && e.round === t.state.round).map((e) => e.type)
			),
			god: t.state.gods && !choosing(t.state, me) ? godOf(t.state, me, t.hidden) : null
		});
		if (!command) throw new Error('Nothing to do');
		t.must(me, command);
	}
}

/** A world with one person, who only watches, and NPC gods. */
export function watched(
	seed: number,
	tempers: Temper[],
	settings: [string, unknown][] = [],
	harsh: Harshness = 'normal'
): Table {
	const t = new Table(seed, ['a']);
	t.must('a', { do: 'setting', path: 'turns.npc', value: harsh });
	tempers.forEach((temper, i) => t.must('a', { do: 'npc', temper, name: `God ${i}` }));
	return t.begin([['map.w', 30], ['map.h', 20], ...settings], { seed, template: 'random', land: 55 });
}
/** Plays until the world ends, with the given number of rounds per age. */
export function whole(t: Table, rounds = 6): Table {
	while (t.state.phase === 'playing') {
		playNpcs(t);
		if (t.state.phase !== 'playing') break;
		for (const p of people(t.state)) {
			if (t.state.ageRound >= rounds && !t.state.ageWish.includes(p.id)) t.must(p.id, { do: 'ageWish', on: true });
			if (choosing(t.state, p.id)) t.must(p.id, { do: 'keepGod', n: 0 });
			if (acting(t.state).includes(p.id)) t.must(p.id, { do: 'endTurn' });
		}
		// Battles of the watching person, if there are any.
		if (t.state.stage === 'battles' && !next(t.state)) t.settle();
	}
	playNpcs(t);
	return t;
}
