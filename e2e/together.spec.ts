import { active, begin, clickMap, command, create, expect, join, person, test } from './fixtures.ts';

test('a pointer is seen by everyone, by mouse, key and finger', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	const guest = await person(browser, server, { viewport: { width: 390, height: 800 }, hasTouch: true });
	[ann, ben, guest].forEach(watch);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await join(guest, url, 'Cleo');
	await begin(ann);
	const map = (await ann.locator('canvas').first().boundingBox())!;
	const [x, y] = [map.x + map.width / 2, map.y + map.height * 0.6];
	const seen = (p: typeof ann, name: string) => p.getByTestId('pointers').getByText(name, { exact: true });

	// Holding the key is enough, and the pointer goes away by itself.
	await ann.mouse.move(x, y);
	await ann.keyboard.down('p');
	await ann.mouse.move(x + 30, y);
	await expect(seen(ben, 'Ann')).toBeVisible();
	await expect(ben.getByText(/^Ann points at: /)).toBeAttached();
	await ann.keyboard.up('p');
	await expect(seen(ben, 'Ann')).toHaveCount(0);

	// The same place of the map, although the screens differ.
	const at = (p: typeof ann, name: string) =>
		seen(p, name).evaluate((e) => {
			const m = new DOMMatrix(getComputedStyle(e.closest('.spot')!).transform);
			return [m.e, m.f];
		});
	await ann.getByRole('button', { name: 'Point for everyone' }).click();
	await ann.mouse.move(x, y);
	await expect(seen(ben, 'Ann')).toBeVisible();
	await expect.poll(async () => Math.round((await at(ben, 'Ann'))[0] - map.width / 2)).toBeLessThan(3);
	// Pointing chooses nothing.
	await ann.mouse.click(x, y);
	await expect(ann.getByRole('tab', { name: 'Chronicle' })).toHaveAttribute('aria-selected', 'true');
	await ann.keyboard.press('Escape');
	await expect(ann.getByRole('button', { name: 'Point for everyone' })).toHaveAttribute('aria-pressed', 'false');

	// On a phone the button switches it on, and a tap points.
	await guest.getByRole('button', { name: 'Point for everyone' }).tap();
	const small = (await guest.locator('canvas').first().boundingBox())!;
	await guest.touchscreen.tap(small.x + small.width / 2, small.y + small.height / 2);
	await expect(seen(ann, 'Cleo')).toBeVisible();

	// Writing a "p" is only writing.
	await ben.getByRole('tab', { name: 'Chat' }).click();
	await ben.getByLabel('Write a message').pressSequentially('pppp');
	await expect(ben.getByLabel('Write a message')).toHaveValue('pppp');
	await expect(seen(ann, 'Ben')).toHaveCount(0);
});

test('only one window is open, and the others wait or come back', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await command(ann, { do: 'setting', values: [['ages.min.0', 1]] });
	await begin(ann);
	const dialogs = ann.locator('dialog[open]:not(.covered)');

	// A window opened from another one leads back to it, and nothing that was written is lost.
	await clickMap(ann);
	await ann.getByRole('button', { name: 'Name this region' }).click();
	const naming = ann.getByRole('dialog', { name: 'Name this region' });
	await naming.getByLabel('Name', { exact: true }).fill('Mossvale');
	const change = naming.getByRole('button', { name: 'Change' });
	await change.click();
	const style = ann.getByRole('dialog', { name: 'Naming style' });
	await expect(style).toBeVisible();
	await expect(naming).toHaveCSS('opacity', '0');
	await expect(dialogs).toHaveCount(1);
	await style.getByRole('button', { name: 'Back' }).click();
	await expect(naming.getByLabel('Name', { exact: true })).toHaveValue('Mossvale');
	await expect(change).toBeFocused();
	await naming.getByRole('button', { name: 'Close' }).click();
	await expect(dialogs).toHaveCount(0);

	// A new age begins while the menu is open. Its window waits.
	await ann.getByRole('button', { name: 'Menu' }).click();
	await expect(ann.getByRole('dialog', { name: 'Aldermoor' })).toBeVisible();
	for (const p of [ann, ben]) await command(p, { do: 'ageWish', on: true });
	for (let i = 0; i < 2; i++) {
		const { now } = await active(ben, ann).catch(() => ({ now: ann }));
		await command(now, { do: 'endTurn' });
	}
	await expect(ann.getByText('Second Age').first()).toBeAttached();
	await expect(dialogs).toHaveCount(1);
	await expect(ann.getByRole('dialog', { name: 'Aldermoor' })).toBeVisible();
	await ann.keyboard.press('Escape');
	await expect(ann.getByRole('dialog', { name: 'Second Age' })).toBeVisible();
	await expect(dialogs).toHaveCount(1);
	await ann.keyboard.press('Escape');
	await expect(dialogs).toHaveCount(0);
});

test('a player can ask to be mentioned on Discord', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	watch(ann);
	await create(ann, 'Aldermoor', 'Ann');
	await begin(ann);
	// Discord itself is not contacted from a test.
	let end: string | null = null;
	await ann.route('**/api/l/*/webhook', (r) => r.fulfill({ json: { active: true, events: ['round'] } }));
	await ann.route('**/api/l/*/discord', (r) => {
		const how = r.request().method();
		if (how === 'POST') end = r.request().postDataJSON().user.slice(-4);
		if (how === 'DELETE') end = null;
		return r.fulfill({ json: { end } });
	});
	await ann.getByRole('button', { name: 'Menu' }).click();
	await ann.getByRole('tab', { name: 'Notifications' }).click();
	await ann.getByLabel('Your Discord user ID').fill('ann#1234');
	await ann.getByRole('button', { name: 'Mention me' }).click();
	await expect(ann.getByText('This is not a Discord user ID.')).toBeVisible();
	await ann.getByLabel('Your Discord user ID').fill('123456789012345678');
	await ann.getByRole('button', { name: 'Mention me' }).click();
	await expect(ann.getByText('Your ID ends in 5678.')).toBeVisible();
	await expect(ann.getByText('The host has not chosen “Next turn”')).toBeVisible();
	await ann.getByRole('dialog').getByRole('button', { name: 'Remove' }).last().click();
	await expect(ann.getByLabel('Your Discord user ID')).toBeVisible();
});
