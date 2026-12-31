import type { Page } from '@playwright/test';
import { begin, command, create, expect, person, power, test } from './fixtures.ts';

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

/** Notes every scroll area that only has something to scroll for a moment. That would make a scroll bar flash. */
function watchScrolling() {
	const w = window as unknown as { flashes: string[] };
	w.flashes = [];
	const since = new Map<string, [number, number]>();
	const ids = new WeakMap<Element, number>();
	let next = 0;
	const look = () => {
		const now = performance.now();
		// Until the fonts are there, a page can be a few pixels taller or shorter. That is not a movement.
		if (document.fonts.status !== 'loaded') since.clear();
		for (const e of document.querySelectorAll('html, .scroll-y, [class*="overflow-"]')) {
			const style = getComputedStyle(e);
			if (!ids.has(e)) ids.set(e, next++);
			for (const [axis, overflow, over] of [
				['down', style.overflowY, e.scrollHeight - e.clientHeight],
				['across', style.overflowX, e.scrollWidth - e.clientWidth]
			] as const) {
				if (overflow !== 'auto' && overflow !== 'scroll' && e !== document.documentElement) continue;
				const key = ids.get(e) + axis;
				const start = since.get(key);
				if (over > 0) since.set(key, [start?.[0] ?? now, Math.max(start?.[1] ?? 0, over)]);
				else if (start) {
					since.delete(key);
					// More than a few pixels is a real change of the page, not a movement.
					if (now - start[0] < 1000 && start[1] <= 40)
						w.flashes.push(`${axis} ${start[1]} px: ${e.tagName}.${e.className}`);
				}
			}
		}
		requestAnimationFrame(look);
	};
	requestAnimationFrame(look);
}

test('no scroll bar flashes while something moves into view', async ({ browser, server }) => {
	test.setTimeout(120_000);
	const page = await person(browser, server, {
		reducedMotion: 'no-preference',
		viewport: { width: 1700, height: 1000 }
	});
	await page.addInitScript(watchScrolling);
	const found: string[] = [];
	const step = async (name: string, act: () => Promise<unknown>) => {
		await act();
		await page.waitForTimeout(700);
		const flashes = await page.evaluate(() => (window as unknown as { flashes: string[] }).flashes.splice(0));
		found.push(...flashes.map((x) => `${name}: ${x}`));
	};
	const url = await create(page, 'Aldermoor', 'Ann');
	for (const n of [1, 2, 3, 4, 5]) await step(`phase ${n}`, () => command(page, { do: 'advance' }));
	for (const name of ['Chat', 'Chronicle', 'Place'])
		await step(`tab ${name}`, () => page.getByRole('tab', { name }).click());
	// Any power will do: which ones can be paid for depends on the dice.
	await step('power', () => page.locator('aside li button.row:not([aria-disabled="true"])').first().click());
	await step('back', () => page.keyboard.press('Escape'));
	await step('menu', () => page.getByRole('button', { name: 'Menu' }).click());
	await step('menu closes', () => page.keyboard.press('Escape'));
	await step('world book', () => page.goto(`${url}/world`));
	const book = page.getByRole('navigation', { name: 'Views' }).getByRole('button', { pressed: false });
	for (const name of (await book.allInnerTexts()).filter((x) => x.trim()))
		await step(`book ${name}`, () => page.getByRole('button', { name, exact: true }).first().click());
	for (const path of ['/', '/imprint', '/help', '/statistics']) await step(path, () => page.goto(server.url + path));
	expect(found).toEqual([]);
});

test('the steps of the introduction change without a scroll bar', async ({ browser, server }) => {
	const page = await person(browser, server, { reducedMotion: 'no-preference' });
	await page.addInitScript(() => localStorage.setItem('crucible', JSON.stringify({ seen: [] })));
	await page.addInitScript(watchScrolling);
	await create(page, 'Aldermoor', 'Ann');
	await begin(page);
	const intro = page.getByRole('dialog');
	for (let i = 0; i < 3; i++) {
		await intro.getByRole('button', { name: 'Next' }).click();
		await page.waitForTimeout(600);
	}
	expect(await page.evaluate(() => (window as unknown as { flashes: string[] }).flashes)).toEqual([]);
});
