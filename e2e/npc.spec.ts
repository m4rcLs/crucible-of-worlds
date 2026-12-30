import { begin, create, expect, join, myTurn, person, test } from './fixtures.ts';

test('NPC gods join, act by themselves, and take over the place of a player', async ({
	browser,
	server,
	watch
}, info) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server, { viewport: { width: 390, height: 800 } });
	watch(ann);
	watch(ben);
	const inert: string[] = [];
	ann.on('console', (m) => m.text().includes('derived_inert') && inert.push(m.text()));
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');

	// Set-up: Ann adds one, everyone sees it, and nobody waits for it.
	await ann.getByRole('button', { name: 'Add an NPC god', exact: true }).click();
	await expect(ann.getByLabel('Name of the god')).not.toHaveValue('');
	await ann.getByLabel('Name of the god').fill('Gor');
	await ann.getByLabel('Temperament').selectOption('Shaper');
	await expect(ann.getByText(/^Raises mountains/)).toBeVisible();
	await ann.screenshot({ path: info.outputPath('add.png') });
	await ann.getByRole('button', { name: 'Add an NPC god', exact: true }).click();
	for (const p of [ann, ben]) await expect(p.getByRole('contentinfo').getByLabel('NPC god')).toBeVisible();
	await expect(ben.getByRole('button', { name: 'Add an NPC god', exact: true })).toHaveCount(0);
	await ann.getByLabel('How far NPC gods go').selectOption('Gentle');
	await expect(ben.getByLabel('How far NPC gods go')).toHaveValue('gentle');
	await ben.getByLabel('How far NPC gods go').scrollIntoViewIfNeeded();
	await ben.screenshot({ path: info.outputPath('phone.png') });
	await begin(ann);
	await expect(ann.getByRole('list', { name: 'Players' }).getByLabel('NPC god')).toHaveCount(1);

	/** Ends turns until something can be seen. */
	const until = async (seen: () => Promise<boolean>) => {
		for (let i = 0; i < 60 && !(await seen()); i++) {
			for (const p of [ann, ben])
				if (await myTurn(p).isVisible())
					await myTurn(p)
						.click({ timeout: 2000 })
						.catch(() => {});
			await ann.waitForTimeout(250);
		}
		expect(await seen()).toBe(true);
	};
	// It acts without anyone doing anything.
	const deed = ann.getByText(/^Gor (turns \d|brings|lets|creates)/);
	await until(async () => (await deed.count()) > 0);
	await ann.screenshot({ path: info.outputPath('acts.png') });

	// Ben keeps his private link and leaves, and another NPC god continues in his place.
	const { token } = await ben.evaluate(async () =>
		(await fetch(`/api/l/${location.pathname.split('/')[2]}/link`)).json()
	);
	await ben.getByRole('button', { name: 'Menu', exact: true }).click();
	await ben.getByRole('tab', { name: 'World', exact: true }).click();
	await ben.getByRole('button', { name: 'Leave world', exact: true }).click();
	await expect(ben).toHaveURL(server.url + '/');
	await ann.getByRole('button', { name: 'Menu', exact: true }).click();
	await ann.getByRole('button', { name: 'Hand over to an NPC god', exact: true }).click();
	await ann.getByLabel('Name of the god').fill('Mira');
	await ann.getByLabel('Temperament').selectOption('Mother');
	await ann.screenshot({ path: info.outputPath('hand.png') });
	await ann.getByRole('button', { name: 'Hand over to an NPC god', exact: true }).last().click();
	await expect(ann.getByText('NPC god, Mother', { exact: true })).toBeVisible();
	await ann.keyboard.press('Escape');
	await expect(ann.getByText(/^Mira takes the place of Ben/).first()).toBeAttached();
	const mira = ann.getByText(/^Mira (turns \d|brings|lets|creates)/);
	await until(async () => (await mira.count()) > 0);

	// Ben comes back with that link and gets his place again.
	await ben.goto(`${url}#k=${token}`);
	await ben.getByLabel('Your name').fill('Benno');
	await ben.getByRole('button', { name: 'Join', exact: true }).click();
	await expect(ann.getByText('Benno continues in place of Mira.').first()).toBeAttached();
	await expect(ann.getByRole('list', { name: 'Players' }).getByLabel('NPC god')).toHaveCount(1);
	expect(inert).toEqual([]);
});
