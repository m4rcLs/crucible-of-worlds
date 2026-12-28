import { active, begin, command, create, expect, join, person, test } from './fixtures.ts';

test('the host chooses size and mixture of the world', async ({ browser, server, watch }) => {
	const page = await person(browser, server);
	watch(page);
	await create(page, 'Aldermoor', 'Ann');
	const tiny = page.getByRole('button', { name: /^Tiny/ });
	await expect(page.getByText('Fits 1 player')).toBeVisible();
	await tiny.click();
	await expect(tiny).toHaveAttribute('aria-pressed', 'true');
	await page.getByLabel(/^Width/).fill('500');
	await page.getByLabel(/^Width/).press('Tab');
	await expect(page.getByLabel(/^Width/)).toHaveValue('60');
	await expect(tiny).toHaveAttribute('aria-pressed', 'false');
	await tiny.click();
	await expect(page.getByLabel(/^Width/)).toHaveValue('21');
	for (let i = 0; i < 4; i++) await command(page, { do: 'advance' });
	const mixed = page.getByRole('slider', { name: /^Mixed lands/ });
	await mixed.fill('100');
	await expect(page.getByText('Mixed lands: 100 %')).toBeVisible();
	await command(page, { do: 'advance' });
	await expect(page.getByText(/First Age · Round 1/).first()).toBeVisible();
	const { state } = await page.evaluate(() =>
		fetch(`/api/l/${location.pathname.split('/')[2]}/state`).then((r) => r.json())
	);
	expect(state.map.terrain).toHaveLength(21 * 14);
	expect(new Set(state.map.terrain).size).toBeGreaterThan(6);
});

test('a people is found by its name on the map', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);
	const { now, other } = await active(ann, ben);
	const { state } = await now.evaluate(() =>
		fetch(`/api/l/${location.pathname.split('/')[2]}/state`).then((r) => r.json())
	);
	const { w, terrain } = state.map;
	const plain = (h: number) => [h - w, h - 1, h, h + 1, h + w].every((n) => terrain[n] === 'grass');
	const hex = terrain.findIndex((_: string, h: number) => h > w * 8 && h % w > 8 && h % w < w - 8 && plain(h));
	const made = await command(now, { do: 'act', action: { do: 'createRace', kind: 'elf', name: 'Aerindi', hex } });
	expect(made).toMatchObject({ ok: true });

	for (const p of [now, other]) {
		await p
			.getByRole('listitem')
			.filter({ hasText: 'Aerindi' })
			.first()
			.getByRole('button', { name: 'Show on map' })
			.click();
		await p.getByRole('tab', { name: 'Place' }).click();
		const card = p.getByRole('region', { name: 'Race' });
		await expect(card).toContainText('Aerindi');
		await expect(card).toContainText('Elves');
		await p.getByRole('complementary').getByRole('button', { name: 'Show on map' }).first().click();
		await p.waitForTimeout(400);
		await p.getByRole('complementary').getByRole('button', { name: 'Close' }).click();
		await expect(card).toBeHidden();
		// The name stands a little above the middle of its land, which is in the middle of the picture now.
		const box = (await p.getByRole('application').boundingBox())!;
		const [x, y] = [box.x + box.width / 2, box.y + box.height / 2 - 34 * 0.9];
		await p.mouse.move(x, y);
		await expect(p.getByText('Open this people')).toBeVisible();
		await p.mouse.click(x, y);
		await expect(card).toContainText('Aerindi');
	}
	await now.getByRole('region', { name: 'Race' }).getByRole('button', { name: 'Command Race' }).click();
	await expect(now.getByRole('heading', { name: 'Command Race' })).toBeVisible();
});
