import { active, begin, command, create, expect, join, myTurn, person, power, test } from './fixtures.ts';

test('a duel, and an action taken back by vote', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await command(ann, { do: 'setting', values: [['rules.avatars', true]] });
	await join(ben, url, 'Ben');
	await begin(ann);
	const game = async (): Promise<any> =>
		ann.evaluate(
			(id) =>
				fetch(`/api/l/${id}/state`)
					.then((r) => r.json())
					.then((r) => r.state),
			url.split('/').pop()
		);
	const s = await game();
	const hex = s.map.terrain.findIndex((x: string) => x === 'grass');
	const weaknesses = [{ name: 'Proud', when: { on: 'form', is: 'dragon' } }];
	for (const name of ['Orla', 'Wulf']) {
		const { now } = await active(ann, ben);
		expect(
			await command(now, { do: 'act', action: { do: 'createAvatar', name, hex, weaknesses } }),
			JSON.stringify(s.settings.power)
		).toMatchObject({ ok: true });
		const at = async () => ((x) => `${x.round}/${x.active}`)(await game());
		const before = await at();
		await myTurn(now).click();
		await expect.poll(at).not.toBe(before);
		// Everyone sees the new turn before the next step.
		await expect(ann.getByText(new RegExp(`Round ${(await game()).round} `)).first()).toBeVisible();
		await expect(ben.getByText(new RegExp(`Round ${(await game()).round} `)).first()).toBeVisible();
	}

	// Duel through the screens: challenge, agree, and the winner decides if the victory is clear.
	const { now, other } = await active(ann, ben);
	await power(now, 'Command Avatar').click();
	await now.getByRole('button', { name: 'Challenge to a duel' }).click();
	const foe = now.getByLabel('Foe', { exact: true });
	if (!(await foe.inputValue())) await foe.selectOption({ index: 1 });
	await now.getByRole('button', { name: 'Do it', exact: true }).click();
	for (const p of [now, other]) {
		await expect(p.getByRole('heading', { name: 'Duel' })).toBeVisible();
		await p.getByRole('button', { name: 'Agree and roll' }).click();
	}
	await expect
		.poll(async () => Object.values<any>((await game()).battles).every((b) => b.phase === 'choice'))
		.toBe(true);
	for (const p of [now, other]) {
		const decide = p.getByRole('button', { name: 'Decide', exact: true });
		if (await decide.isVisible()) await decide.click();
	}
	await expect.poll(async () => Object.keys((await game()).battles).length).toBe(0);
	for (const p of [now, other]) if (await p.getByRole('dialog').isVisible()) await p.keyboard.press('Escape');

	// Objection: the others vote, and the world is as before.
	const before = (await game()).map.terrain;
	await command(now, { do: 'act', action: { do: 'shapeLand', terrain: 'desert', hexes: [hex], size: 3 } });
	expect((await game()).map.terrain).not.toEqual(before);
	const entry = other
		.getByRole('listitem')
		.filter({ hasText: /desert/i })
		.first();
	await entry.getByRole('button', { name: 'Details' }).click();
	await other.getByRole('button', { name: 'Object', exact: true }).click();
	// Mercy or cruelty in the duel can open a second vote, about the alignment of the avatar.
	const vote = now.getByRole('listitem').filter({ hasText: 'Take back an action' });
	await vote.getByRole('button', { name: 'Yes', exact: true }).click();
	await expect.poll(async () => (await game()).map.terrain).toEqual(before);
});

test('the map of an exported world can start a new one', async ({ browser, server, watch }) => {
	const page = await person(browser, server);
	watch(page);
	const url = await create(page, 'Old world', 'Ann');
	await begin(page);
	await page.goto(`${url}/world`);
	await page.getByRole('button', { name: 'Export' }).click();
	const waiting = page.waitForEvent('download');
	await page.getByRole('button', { name: 'JSON' }).click();
	const file = await (await waiting).path();
	await create(page, 'New world', 'Ann');
	for (let i = 0; i < 4; i++) await command(page, { do: 'advance' });
	await page.locator('input[type=file]').setInputFiles({
		name: 'old.json',
		mimeType: 'application/json',
		buffer: (await import('node:fs')).readFileSync(file)
	});
	await expect(page.getByRole('button', { name: 'Back to the generator' })).toBeVisible();
});
