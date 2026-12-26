import { active, begin, command, create, expect, join, person, test } from './fixtures.ts';
import type { Page } from '@playwright/test';

const state = (page: Page) =>
	page.evaluate(async () => (await fetch(`/api/l/${location.pathname.split('/')[2]}/state`)).json());
const act = (page: Page, action: object) => command(page, { do: 'act', action });

/** What a player could do for each simple objective of the First Age that a single place allows. */
function deed(card: string, hex: number, river: number[]): object | null {
	const land = (terrain: string) => ({ do: 'shapeLand', terrain, hexes: [hex] });
	switch (card) {
		case 'h3':
			return land('crystal');
		case 'h5':
			return { do: 'shapeLand', landmark: 'monolith', name: 'The Needle', hexes: [hex] };
		case 'h7':
			return land('jungle');
		case 'h10':
			return land('chasm');
		case 'hJ':
			return land('peaks');
		case 'h8':
			return { do: 'shapeLand', river: true, hexes: river, size: 19 };
	}
	return null;
}

test('gods stay secret, objectives pay, and the gods have the last word', async ({ browser, server, watch }) => {
	test.setTimeout(120_000);
	const a = await person(browser, server);
	const b = await person(browser, server);
	watch(a);
	watch(b);
	const heard: string[] = [];
	b.on('response', async (r) => {
		if (/\/(state|history|cmd)$/.test(new URL(r.url()).pathname)) heard.push(await r.text().catch(() => ''));
	});
	const url = await create(a, 'Olympus', 'Mira');
	await a.getByRole('checkbox', { name: /Secret gods/ }).check();
	await a.getByRole('checkbox', { name: /Bonus objectives/ }).check();
	await join(b, url, 'Jon');
	const short = [0, 1, 2].flatMap((x) => [
		[`ages.min.${x}`, 1],
		[`ages.free.${x}`, 1]
	]);
	await command(a, { do: 'setting', values: [...short, ['map.w', 20], ['map.h', 14]] });
	await command(a, { do: 'gen', template: 'one', land: 80, mountains: 0, rivers: 0, seed: 3 });
	await begin(a);

	// Everyone chooses between two gods that nobody else receives.
	for (const p of [a, b]) {
		const box = p.getByRole('dialog', { name: 'Which god will you be?' });
		await expect(box).toBeVisible();
		await box.getByRole('button', { name: /^Be / }).nth(1).click();
		await expect(box).toBeHidden();
		await p.getByRole('tab', { name: 'Gods' }).click();
		await expect(p.getByText('Only you see this.', { exact: false })).toBeVisible();
	}
	const [mine, theirs] = [await state(a), await state(b)];
	expect(mine.own.kept).toBe(1);
	expect(mine.own.gods.some((g: number) => theirs.own.gods.includes(g))).toBe(false);
	expect(mine.state).toEqual(theirs.state);
	for (const x of heard)
		if (x.includes('"own"')) expect(JSON.parse(x).own?.gods ?? theirs.own.gods).toEqual(theirs.own.gods);

	// An objective, as soon as one lies open that a single action can fulfil.
	let done = false;
	for (let i = 0; i < 14 && !done; i++) {
		const { now } = await active(a, b);
		const { state: s, me } = await state(now);
		const grass = (h: number) => s.map.terrain[h] === 'grass';
		const line = s.map.terrain.findIndex((_: string, h: number) =>
			[0, 1, 2, 3, 4].every((k) => grass(h + k) && (h % 20) + k < 20)
		);
		const card = s.goals.row.find((c: string) => deed(c, line, []));
		if (!card) {
			await command(now, { do: 'endTurn' });
			await expect
				.poll(async () => (await state(now)).state.active !== s.active || (await state(now)).state.round > s.round)
				.toBe(true);
			continue;
		}
		expect(
			(
				await act(
					now,
					deed(
						card,
						line,
						[0, 1, 2, 3, 4].map((k) => line + k)
					)!
				)
			).ok
		).toBe(true);
		const place = now.locator(`[data-goal="${card}"]`);
		await place.getByRole('button').click();
		const words = place.getByLabel('How does your turn fulfil this?');
		if (await words.isVisible()) await words.fill('Even the clouds have to walk around it.');
		await place.getByRole('button', { name: 'Fulfil', exact: true }).click();
		await expect(now.getByText('with your next dice').first()).toBeVisible();
		expect((await state(now)).state.goals.due[me]).toBeGreaterThanOrEqual(2);
		done = true;
	}
	expect(done).toBe(true);

	// The age ends: now everyone sees who was who.
	const next = async () => {
		await command(a, { do: 'ageWish', on: true });
		const { age, phase } = (await state(a)).state;
		for (let i = 0; i < 4; i++) {
			const { state: s, me } = await state(a);
			if (s.age !== age || s.phase !== phase) break;
			await command(s.order[s.active] === me ? a : b, { do: 'endTurn' });
		}
	};
	await next();
	const dialog = b.getByRole('dialog', { name: 'Second Age' });
	await expect(dialog.getByText('The gods show themselves')).toBeVisible();
	await expect(dialog.getByText(/^Mira · \d+ marks?$/)).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(b.getByRole('dialog', { name: 'Which god will you be?' })).toBeVisible();
	await next();

	// A prophecy, then the end and the epilogue.
	await a.reload();
	await b.reload();
	for (const p of [a, b]) {
		await p.getByRole('dialog').getByRole('button', { name: /^Be / }).first().click();
		await p.getByRole('tab', { name: 'Gods' }).click();
	}
	const { now, other } = await active(a, b);
	await now.getByRole('textbox', { name: 'Prophesy' }).fill('The mountains will learn to swim.');
	await now.getByRole('button', { name: 'Prophesy' }).click();
	await expect(other.getByText('The mountains will learn to swim.').first()).toBeVisible();
	await next();
	await expect(a.getByRole('dialog', { name: 'The gods show themselves' })).toBeVisible();
	const first = (await state(a)).state.epilogue.list[0].seat === mine.me ? a : b;
	const second = first === a ? b : a;
	for (const [p, text] of [
		[first, 'The mountains swam.'],
		[second, 'And nobody was surprised.']
	] as const) {
		await p.goto(`${url}/world#epilogue`);
		await p.getByRole('textbox', { name: 'Sentence 1' }).fill(text);
		await p.getByRole('button', { name: 'Tell it' }).click();
		await expect(p.getByText(text)).toBeVisible();
	}
	await expect(second.getByText('The mountains swam.')).toBeVisible();
	await expect(second.getByRole('textbox')).toHaveCount(0);
});
