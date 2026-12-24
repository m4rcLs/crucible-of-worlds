import { active, command, create, expect, join, myTurn, person, power, test } from './fixtures.ts';
import type { Page } from '@playwright/test';

const state = (page: Page) =>
	page.evaluate(async () => (await fetch(`/api/l/${location.pathname.split('/')[2]}/state`)).json());
const act = async (page: Page, action: object) => {
	const r = await command(page, { do: 'act', action });
	expect(r, JSON.stringify(action)).toMatchObject({ ok: true });
};

test('a battle with secret orders, from raising the armies to the fate of the city', async ({
	browser,
	server,
	watch
}) => {
	test.setTimeout(120_000);
	const a = await person(browser, server);
	const b = await person(browser, server);
	watch(a);
	watch(b);
	const url = await create(a, 'Marches', 'Mira');
	await a.getByRole('checkbox', { name: /Battles with orders/ }).check();
	// Different sizes of cities belong to it.
	await expect(a.getByRole('checkbox', { name: /Cities grow/ })).toBeChecked();
	await join(b, url, 'Jon');
	await command(a, {
		do: 'setting',
		values: [
			['map.w', 20],
			['map.h', 14],
			['power.start', 400],
			['limits.armies', 3]
		]
	});
	await command(a, { do: 'gen', template: 'one', land: 80, mountains: 0, rivers: 0, seed: 3 });
	for (let i = 0; i < 5; i++) await command(a, { do: 'advance' });
	await expect(a.getByText(/First Age · Round 1/).first()).toBeVisible();
	const { state: s } = await state(a);
	const hex = s.map.terrain.findIndex(
		(_: string, h: number) => h % 20 < 18 && [0, 1].every((k) => s.map.terrain[h + k] === 'grass')
	);

	const folk: Record<string, { race: string; city: string }> = {};
	/** Ends the current turn. The same player may well have the next one, at the start of a new round. */
	const pass = async () => {
		const { now } = await active(a, b);
		const mark = async () => {
			const { state: x } = await state(now);
			return `${x.round}:${x.active}:${x.stage}`;
		};
		const before = await mark();
		await command(now, { do: 'endTurn' });
		await expect.poll(mark).not.toBe(before);
	};
	const until = async (p: Page) => {
		for (let i = 0; i < 6 && !(await myTurn(p).isVisible()); i++) {
			await pass();
			await expect.poll(async () => (await myTurn(a).isVisible()) !== (await myTurn(b).isVisible())).toBe(true);
		}
	};
	for (const [p, kind, at] of [
		[a, 'elf', hex],
		[b, 'orc', hex + 1]
	] as const) {
		await until(p);
		await act(p, { do: 'createRace', kind, name: `Folk of ${kind}`, hex: at });
		const race = Object.keys((await state(p)).state.races).at(-1)!;
		await act(p, { do: 'commandRace', race, task: 'city', name: `Town of ${kind}`, hex: at, reason: 'near' });
		const city = Object.keys((await state(p)).state.cities).at(-1)!;
		const target = { t: 'race', id: race };
		for (const name of ['Archery', 'Bronze'])
			await act(p, { do: 'advance', target, name: `${name} of ${kind}`, military: true });
		folk[kind] = { race, city };
	}

	// Jon raises an army and chooses the troops.
	await power(b, 'Command City').click();
	await b.getByRole('button', { name: 'Raise an army' }).click();
	await b.getByLabel('City').first().selectOption(folk.orc.city);
	await expect(b.getByText('12 troops')).toBeVisible();
	await b.getByRole('button', { name: 'More: archers' }).click();
	await expect(b.getByText('1 too many.')).toBeVisible();
	await b.getByRole('button', { name: 'Fewer: trained infantry' }).click();
	await expect(b.getByText('All assigned.')).toBeVisible();
	await act(b, { do: 'commandCity', city: folk.orc.city, task: 'army', name: 'Red Host' });
	await until(a);
	await act(a, { do: 'commandCity', city: folk.elf.city, task: 'army', name: 'Leaf Guard' });
	await until(b);
	const host = Object.values<any>((await state(b)).state.armies).find((m) => m.name === 'Red Host');
	await act(b, { do: 'commandRace', race: folk.orc.race, task: 'march', army: host.id, to: hex, attack: true });
	for (let i = 0; i < 6 && !Object.keys((await state(a)).state.battles).length; i++) await pass();

	// The battle opens for both. Nobody sees what the other one has ordered.
	const [mine, theirs] = [a, b].map((p) => p.getByRole('dialog', { name: 'Battle' }));
	await expect(mine).toBeVisible();
	await expect(theirs).toBeVisible();
	const archers = theirs.getByRole('group', { name: 'Archers' });
	await archers.getByRole('button', { name: 'Shoot' }).click();
	await expect(archers.getByRole('button', { name: 'Shoot' })).toHaveAttribute('aria-pressed', 'true');
	const infantry = theirs.getByRole('group', { name: 'Trained infantry' });
	await infantry.getByRole('button', { name: 'Go around' }).click();
	await infantry.scrollIntoViewIfNeeded();
	await theirs.getByRole('button', { name: 'Give orders' }).click();
	await expect(theirs.getByRole('button', { name: 'Waiting for Mira' })).toBeDisabled();
	await expect(mine.getByText('Orders given')).toBeVisible();
	expect(JSON.stringify(await state(a))).not.toContain('"flank"');
	expect(JSON.stringify((await state(b)).own.orders)).toContain('"flank"');
	await mine.getByRole('button', { name: 'Give orders' }).click();
	await expect(mine.getByText('What happened in round 1')).toBeVisible();
	await expect(
		theirs.getByText('Attacked from the side.', { exact: false }).or(theirs.getByText('Another group')).first()
	).toBeVisible();
	await mine.getByText('What happened in round 1').scrollIntoViewIfNeeded();

	// Both agree to finish quickly, and the winner decides. A loser whose army is gone has nothing left to do.
	if (Object.values<any>((await state(a)).state.battles)[0]?.phase === 'orders') {
		await theirs.getByRole('button', { name: 'Finish quickly' }).click();
		await expect(mine.getByText('Wants to finish quickly')).toBeVisible();
		await mine.getByRole('button', { name: 'Finish quickly' }).click();
	}
	await expect
		.poll(async () => Object.values<any>((await state(a)).state.battles)[0]?.phase ?? 'over')
		.not.toBe('orders');
	const left = Object.values<any>((await state(a)).state.battles)[0];
	if (left) {
		const winner = left.winner === 'a' ? theirs : mine;
		await winner.getByRole('button', { name: /^Decide/ }).click();
	}
	await expect(mine).toBeHidden();
	const { state: end } = await state(a);
	expect(Object.values<any>(end.armies).filter((m) => m.state === 'scattered')).toHaveLength(1);
	await a.getByRole('tab', { name: 'Chronicle' }).click();
	await expect(a.getByText(/of the battle: /).first()).toBeVisible();
});
