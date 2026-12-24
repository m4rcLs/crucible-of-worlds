import { expect, person, test } from './fixtures.ts';

test('gods, objectives and tally sheet can be printed for a game with real cards', async ({
	browser,
	server,
	watch
}) => {
	const page = await person(browser, server);
	watch(page);
	await page.goto(`${server.url}/help`);
	await page.getByRole('link', { name: /Playing without a screen/ }).click();
	await expect(page.getByRole('heading', { name: 'At the table', level: 1 })).toBeVisible();
	await expect(page.getByRole('row', { name: /Auralon, the Earth-Heart/ })).toContainText('A');
	// Two suits of thirteen cards for each of the three ages.
	await expect(page.locator('.goals li')).toHaveCount(78);
	await expect(page.locator('#tally').getByRole('row')).toHaveCount(30);
	// Message keys without a text would show up as they are.
	expect(await page.locator('main').innerText()).not.toMatch(/\b[a-z]+_[a-z0-9_]+\b/);
	const button = page.getByRole('button', { name: 'Print these pages' });
	await expect(button).toBeVisible();
	await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
	await expect(button).toBeHidden();
	await expect(page.getByRole('contentinfo')).toBeHidden();
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).color)).toBe('rgb(0, 0, 0)');
});
