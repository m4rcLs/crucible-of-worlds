import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { directors, tempers, type Temper } from '#lib/engine/catalog.ts';
import { alive, FATES, fateKeys, tension } from '#lib/engine/index.ts';
import { playNpcs, watched, whole } from './testing.ts';

/**
 * Worlds with a Director, for its numbers. Not part of the ordinary tests:
 * SIM=1000 SIM_OUT=/tmp/director pnpm exec vitest run src/lib/npc/director.simulation.test.ts
 * SIM_PART=2/4 plays only the second quarter, so that several can run side by side.
 */
const games = Number(process.env.SIM ?? 0);
const [part, parts] = (process.env.SIM_PART ?? '1/1').split('/').map(Number);
const on = (...rules: string[]): [string, unknown][] => rules.map((k) => [`rules.${k}`, true]);
const sets: [string, unknown][][] = [
	[],
	on('citySize', 'avatars'),
	on('citySize', 'avatars', 'gods', 'goals', 'firstCity'),
	[...on('citySize', 'wholePeople'), ['turns.together', true]]
];
/** Three NPC gods, one alone, or two with a person who only watches. */
const groups = [3, 3, 1, 2];

for (const who of directors)
	test.runIf(games && process.env.SIM_WHO !== 'none')(`${games} worlds, ${who}`, { timeout: 3_600_000 }, () => {
		const n: Record<string, number> = {};
		const add = (k: string, x = 1) => (n[k] = (n[k] ?? 0) + x);
		const spent: Record<string, number[]> = {};
		for (let i = part - 1; i < games; i += parts) {
			const many = groups[i % groups.length];
			const list = Array.from({ length: many }, (_, k) => tempers[(i + k * (1 + (i % 2))) % 6]) as Temper[];
			const rounds = 6 + (i % 4);
			const t = watched(i + 1, list, [['turns.director', who], ...sets[Math.floor(i / 4) % sets.length]]);
			playNpcs(t);
			whole(t, rounds);
			const s = t.state;
			add('worlds');
			if (!alive(s.races).length) add('empty');
			add('peoples', alive(s.races).length);
			add('cities', alive(s.cities).filter((c) => c.level > 0).length);
			add('ruins', alive(s.cities).filter((c) => !c.level).length);
			add('tension', tension(s));
			for (const p of Object.values(s.seats))
				if (p.npc) (spent[p.npc.temper] ??= []).push(Object.values(p.spent).reduce((a, b) => a + b, 0) / (3 * rounds));
			let last: any = null;
			let quiet = 0;
			let age = -1;
			let round = 0;
			for (const e of t.events) {
				if (e.type === 'round') {
					if (e.age !== age) [age, quiet, round] = [e.age, 0, 0];
					quiet++;
					round++;
				}
				if (!e.type.startsWith('omen')) continue;
				add(e.type);
				if (e.type === 'omen') {
					add(`mood ${e.data.mood}`);
					add(`age ${e.age}`);
					add(`key ${e.data.key}`);
					if (last && FATES[e.data.key].after.includes(last.data.key)) add('one led to another');
					add(`weight ${FATES[e.data.key].weight}, age ${e.age}`);
					expect(round).toBeGreaterThan(2);
					// Four at most: three quiet rounds, then the one with the event.
					expect(quiet).toBeLessThan(5);
				}
				if (e.type === 'omenEnd') last = e;
				if (e.type === 'omen') quiet = 0;
			}
		}
		const w = n.worlds;
		const line = Object.entries(n)
			.sort()
			.map(([k, x]) => `${k}: ${k === 'worlds' || k === 'empty' ? x : (x / w).toFixed(2)}`);
		const mean = Object.entries(spent)
			.sort()
			.map(([k, l]) => `spent per round, ${k}: ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(2)}`);
		const never = who === 'off' ? [] : fateKeys.filter((k) => !n[`key ${k}`]);
		const file = `${process.env.SIM_OUT ?? 'director'}-${who}-${part}.txt`;
		writeFileSync(file, [...line, ...mean, `never: ${never.join(', ')}`].join('\n') + '\n');
		expect(n.empty ?? 0).toBe(0);
	});
