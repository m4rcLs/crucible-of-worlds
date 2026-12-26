import type { Page } from '@playwright/test';
import { begin, create, expect, person, power, test } from './fixtures.ts';

/** Everything that moves for a noticeable time. */
const moving = (page: Page) =>
	page.evaluate(() =>
		document
			.getAnimations()
			.filter((a) => Number(a.effect?.getComputedTiming().duration ?? 0) > 1)
			.map((a) => {
				const e = a.effect as KeyframeEffect;
				return `${e.target?.tagName}.${e.target?.className} ${e.pseudoElement ?? ''}`;
			})
	);

test('with movement, dialogs give the focus back and pages can be turned', async ({ browser, server, watch }) => {
	// Every movement is drawn in full here, which takes long on a busy computer.
	test.setTimeout(120_000);
	const page = await person(browser, server, { reducedMotion: 'no-preference' });
	watch(page);
	const url = await create(page, 'Aldermoor', 'Ann');
	await begin(page);
	const menu = page.getByRole('button', { name: 'Menu' });
	for (const close of ['Escape', 'button']) {
		await menu.click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		if (close === 'Escape') await page.keyboard.press('Escape');
		else await dialog.getByRole('button', { name: 'Close' }).click();
		await expect(dialog).toHaveCount(0);
		await expect(menu).toBeFocused();
	}
	// A form and back again.
	await power(page, 'Shape Land').click();
	await expect(page.getByRole('heading', { name: 'Shape Land' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(power(page, 'Shape Land')).toBeVisible();
	// The world book and back.
	await page.getByRole('link', { name: 'World book' }).click();
	await expect(page).toHaveURL(`${url}/world`);
	await page.getByRole('button', { name: 'Lore' }).click();
	await page.getByRole('link', { name: 'To the game' }).click();
	await expect(page).toHaveURL(url);
	await expect(power(page, 'Shape Land')).toBeVisible();
	// Light and dark fade into each other.
	await page.goto('/');
	await page.getByRole('button', { name: 'Display' }).first().click();
	for (const theme of ['Dark', 'Light']) {
		await page.getByRole('button', { name: theme, exact: true }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
	}
	await expect(page.locator('html')).not.toHaveAttribute('data-swap');
});

test('without movement, nothing moves, not even on the next visit', async ({ browser, server, watch }) => {
	const page = await person(browser, server, { reducedMotion: 'no-preference' });
	watch(page);
	await page.goto('/');
	await page.getByRole('button', { name: 'Display' }).first().click();
	await page.getByRole('button', { name: 'None', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-motion', 'still');
	// The page already arrives like this from the server.
	const html = await (await page.context().request.get('/')).text();
	expect(html).toContain('data-motion="still"');
	await create(page, 'Aldermoor', 'Ann');
	await begin(page);
	await page.getByRole('button', { name: 'Menu' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	expect(await moving(page)).toEqual([]);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
});
