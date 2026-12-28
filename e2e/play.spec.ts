import { active, begin, clickMap, create, expect, join, myTurn, person, power, test, visitor } from './fixtures.ts';

test('two players set up a world together, step by step', async ({ browser, server, watch }) => {
	// Two browsers and five steps: slow when other tests share the processor.
	test.setTimeout(120_000);
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await expect(ann.getByRole('contentinfo').getByText('Ben')).toBeVisible();

	const next = async (step: string) => {
		for (const p of [ann, ben]) await p.getByRole('contentinfo').getByRole('button', { name: /ready/i }).click();
		for (const p of [ann, ben]) await expect(p.getByRole('heading', { name: step, level: 2 })).toBeVisible();
	};
	await next('Palette');
	await ann.getByLabel('Entry for the palette').fill('Singing stones');
	await ann.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(ben.getByText('Singing stones')).toBeVisible();
	await ben.getByRole('button', { name: 'Pass', exact: true }).click();
	await ann.getByRole('button', { name: 'Pass', exact: true }).click();
	await expect(ben.getByText('The palette is complete.')).toBeVisible();
	await next('Races');
	await next('Lands');
	// Without a game master, the group votes.
	await ann.getByRole('button', { name: 'Without fantasy lands' }).click();
	await ben.getByRole('button', { name: 'Yes', exact: true }).click();
	await expect(ann.getByRole('button', { name: 'Yes', exact: true })).toBeHidden();
	await next('Map');
	for (const p of [ann, ben]) await p.getByRole('button', { name: 'Ready to begin' }).click();
	for (const p of [ann, ben]) await expect(p.getByText(/First Age · Round 1/).first()).toBeVisible();
});

test('actions appear for everyone, and a server restart in mid-game loses nothing', async ({
	browser,
	server,
	watch
}) => {
	// Finding the server again alone may take 25 seconds.
	test.setTimeout(120_000);
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);

	const { now, other } = await active(ann, ben);
	await power(now, 'Shape Land').click();
	await now.getByRole('button', { name: 'Desert' }).click();
	await clickMap(now);
	await now.getByRole('button', { name: 'Do it', exact: true }).click();
	await expect(other.getByText('Show on map').first()).toBeVisible();
	await expect(now.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();

	// The hard way: no chance to say goodbye.
	await server.stop('SIGKILL');
	await expect(other.getByText('Connecting again …')).toBeVisible();
	await server.start();
	await expect(other.getByText('Connecting again …')).toBeHidden({ timeout: 25_000 });

	await myTurn(now).click();
	await expect(myTurn(other)).toBeVisible();
	await expect(myTurn(now)).toBeHidden();
	await other.reload();
	await expect(myTurn(other)).toBeVisible();
	await expect(other.getByText('Show on map').first()).toBeVisible();
});

test('chat reaches the others and text is never run as code', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, '<b>Bold</b> world', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);
	for (const p of [ann, ben]) await p.getByRole('tab', { name: 'Chat' }).click();
	const evil = '<img src=x onerror="document.title=\'hacked\'">';
	await ann.getByLabel('Write a message').fill(evil);
	await ann.getByRole('button', { name: 'Send' }).click();
	await expect(ben.getByRole('log').getByText(evil)).toBeVisible();
	await expect(ben.getByText('<b>Bold</b> world').first()).toBeVisible();
	expect(await ben.title()).not.toContain('hacked');
});

test('practice with the introduction, and everything by keyboard', async ({ browser, server, watch }) => {
	const context = await browser.newContext(visitor(server));
	const page = await context.newPage();
	watch(page);
	await page.goto('/');
	await page.getByRole('button', { name: 'Start practising' }).click();
	await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeHidden();
	await power(page, 'Shape Land').focus();
	await page.keyboard.press('Enter');
	await page.getByRole('application').focus();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	const go = page.getByRole('button', { name: 'Do it', exact: true });
	await expect(go).toBeEnabled();
	await go.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
	await page.getByRole('button', { name: 'Undo', exact: true }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});
