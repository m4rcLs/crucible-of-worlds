import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { tempers, type Harshness, type Temper } from '#lib/engine/catalog.ts';
import { alive } from '#lib/engine/index.ts';
import { watched, whole } from './testing.ts';

/**
 * Many worlds played by NPC gods alone, for their numbers. Not part of the ordinary tests:
 * SIM=1000 SIM_OUT=/tmp/npc pnpm exec vitest run src/lib/npc/simulation.test.ts
 */
const games = Number(process.env.SIM ?? 0);
const table = (rows: Record<string, Record<string, number>>): string => {
	const cols = [...new Set(Object.values(rows).flatMap((x) => Object.keys(x)))];
	const line = (name: string, list: (string | number)[]) =>
		name.padEnd(13) + list.map((x) => String(x).padStart(11)).join('');
	return [
		line('', cols),
		...Object.entries(rows).map(([k, x]) =>
			line(
				k,
				cols.map((c) => x[c] ?? '')
			)
		)
	].join('\n');
};
/** The rulebook, and every way the group can change how a round runs. */
const on = (...rules: string[]): [string, unknown][] => rules.map((k) => [`rules.${k}`, true]);
const sets: [string, unknown][][] = [
	[],
	on('citySize', 'avatars'),
	on('citySize', 'avatars', 'gods', 'goals', 'firstCity'),
	on('citySize', 'avatars', 'orders', 'harshClimate', 'hardMarch', 'clash', 'tainted'),
	[...on('gods', 'goals', 'wholePeople'), ['turns.together', true]]
];

for (const harsh of ['gentle', 'normal', 'merciless'] as Harshness[])
	test.runIf(games)(`${games} worlds, ${harsh}`, { timeout: 3_600_000 }, () => {
		const sum: Record<string, Record<string, number>> = {};
		const deeds: Record<string, Record<string, number>> = {};
		const add = (o: typeof sum, k: string, x: string, n = 1) => ((o[k] ??= {})[x] = (o[k][x] ?? 0) + n);
		let empty = 0;
		let steps = 0;
		const from = Date.now();
		for (let i = 0; i < games; i++) {
			const list = [0, 1, 2].map((n) => tempers[(i * (1 + (i % 5 > 2 ? 1 : 0)) + n * (1 + (i % 2))) % 6]) as Temper[];
			const t = whole(watched(i + 1, list, sets[i % sets.length], harsh));
			const s = t.state;
			if (!alive(s.races).length) empty++;
			steps += t.events.length;
			for (const p of Object.values(s.seats)) {
				if (!p.npc) continue;
				const k = p.npc.temper;
				add(sum, k, 'games');
				add(
					sum,
					k,
					'spent',
					Object.values(p.spent).reduce((a, b) => a + b, 0)
				);
				add(sum, k, 'left', p.power);
				add(sum, k, 'races', alive(s.races).filter((x) => x.creators.includes(p.id)).length);
				add(sum, k, 'cities', alive(s.cities).filter((x) => x.level > 0 && x.by === p.id).length);
				add(sum, k, 'hexes', s.map!.owner.filter((x) => x && s.races[x].creators.includes(p.id)).length);
				add(sum, k, 'orders', alive(s.orders).filter((x) => x.by === p.id).length);
				add(sum, k, 'avatars', alive(s.avatars).filter((x) => x.by === p.id).length);
				add(sum, k, 'things', alive(s.artifacts).filter((x) => x.by === p.id).length);
			}
			for (const e of t.events) {
				const k = e.seat && s.seats[e.seat]?.npc?.temper;
				if (k && !e.data.quiet) add(deeds, e.type, k);
				if (e.type === 'fail') add(deeds, 'fail', String(e.data.why));
			}
		}
		const mean = Object.fromEntries(
			Object.entries(sum).map(([k, x]) => [
				k,
				Object.fromEntries(Object.entries(x).map(([y, n]) => [y, y === 'games' ? n : +(n / x.games).toFixed(1)]))
			])
		);
		const rare = Object.fromEntries(
			Object.entries(deeds)
				.sort()
				.map(([k, x]) => [
					k,
					Object.fromEntries(Object.entries(x).map(([y, n]) => [y, sum[y] ? +(n / sum[y].games).toFixed(1) : n]))
				])
		);
		const about = { empty, eventsPerWorld: Math.round(steps / games), seconds: (Date.now() - from) / 1000 };
		const { fail, ...rest } = rare;
		writeFileSync(
			`${process.env.SIM_OUT ?? 'npc'}-${harsh}.txt`,
			[JSON.stringify(about), table(mean), table(rest), JSON.stringify(fail ?? {})].join('\n\n') + '\n'
		);
		expect(empty).toBe(0);
	});
