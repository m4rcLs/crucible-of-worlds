import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { begin, command, create, expect, join, person, test } from './fixtures.ts';

test('the Director announces an event, and the gods prevent it, redirect it or use it', async ({
	browser,
	server,
	watch
}, info) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server, { viewport: { width: 390, height: 800 }, colorScheme: 'dark' });
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Omenfall', 'Ann');
	await join(ben, url, 'Ben');

	// Off by default. The host chooses, and everyone reads what it means.
	const teller = (p: Page) => p.getByRole('combobox', { name: 'Director', exact: true });
	await expect(teller(ann)).toHaveValue('off');
	await expect(teller(ben)).toBeDisabled();
	await teller(ann).selectOption('The Gambler');
	await expect(ben.getByText('Knows no rhythm. Anything can happen at any time.')).toBeVisible();
	await teller(ben).scrollIntoViewIfNeeded();
	await ben.screenshot({ path: info.outputPath('setup-phone.png') });
	await begin(ann);

	const chip = (p: Page) => p.getByRole('button', { name: /^Show omen: / });
	const card = (p: Page) => p.getByRole('region', { name: /^Omen: / });
	const closeDice = async (p: Page) => {
		const dice = p.getByRole('region', { name: 'Dice of this round', exact: true });
		if (await dice.isVisible()) await dice.getByRole('button', { name: 'Close', exact: true }).click();
	};
	const round = () =>
		ann
			.getByText(/Round \d+/)
			.first()
			.textContent();
	/** Both end their turns until the next round begins, or until something is announced. */
	const next = async (until: 'omen' | 'round') => {
		for (let i = 0; i < 12; i++) {
			const now = await round();
			await expect(async () => {
				for (const p of [ann, ben]) if ((await round()) === now) await command(p, { do: 'endTurn' });
				expect(await round()).not.toBe(now);
			}).toPass({ timeout: 10_000, intervals: [100] });
			if (until === 'round' || (await chip(ann).count())) return;
		}
		throw new Error('Nothing was announced');
	};

	await next('omen');
	// The dice of the round tell of it as well.
	await expect(
		ann.getByRole('region', { name: 'Dice of this round', exact: true }).getByRole('button', { name: 'Details' })
	).toBeVisible();
	await ann.screenshot({ path: info.outputPath('announced.png') });
	await ann
		.getByRole('region', { name: 'Dice of this round', exact: true })
		.getByRole('button', { name: 'Details' })
		.click();
	await expect(card(ann)).toBeVisible();
	await expect(card(ann).getByText('Happens at the end of this round.')).toBeVisible();

	// Together they prevent it. It does not matter whose turn it is.
	await card(ann)
		.getByRole('button', { name: /^Prevent / })
		.click();
	await card(ann).getByLabel('Your share').fill('1');
	await ann.screenshot({ path: info.outputPath('prevent.png') });
	await card(ann)
		.getByRole('button', { name: /^Prevent · 1$/ })
		.click();
	await expect(card(ann).getByText(/^1 of \d given$/)).toBeVisible();
	await closeDice(ben);
	await chip(ben).click();
	await expect(card(ben).getByText(/^1 of \d given$/)).toBeVisible();
	await card(ben)
		.getByRole('button', { name: /^Prevent / })
		.click();
	await ben.screenshot({ path: info.outputPath('prevent-phone.png') });
	await card(ben)
		.getByRole('button', { name: /^Prevent · \d$/ })
		.click();
	await expect(card(ann)).toHaveCount(0);
	await expect(chip(ben)).toHaveCount(0);
	await expect(ann.getByText(/^Prevented by Ann and Ben: /).first()).toBeAttached();

	// The next one is redirected if there is another place, and Ben makes a hero of it.
	await next('omen');
	for (const p of [ann, ben]) await closeDice(p);
	await chip(ann).click();
	const redirect = card(ann).getByRole('button', { name: /^Redirect / });
	if (await redirect.isEnabled()) {
		await redirect.click();
		const to = card(ann).getByLabel('Where to');
		if ((await to.locator('option').count()) > 1) await to.selectOption({ index: 1 });
		await ann.screenshot({ path: info.outputPath('redirect.png') });
		await card(ann)
			.getByRole('button', { name: /^Redirect · \d$/ })
			.click();
		await expect(card(ann).getByText('Ann has redirected it.')).toBeVisible();
		await expect(redirect).toBeDisabled();
	}
	await chip(ben).click();
	await card(ben).getByRole('button', { name: /^Use / }).click();
	await card(ben).getByLabel('What comes out of it').selectOption('avatar');
	await card(ben).getByLabel('Name', { exact: true }).fill('Ilvara');
	await card(ben)
		.getByRole('button', { name: /^Use · 4$/ })
		.scrollIntoViewIfNeeded();
	await ben.screenshot({ path: info.outputPath('use-phone.png') });
	for (const p of [ann, ben]) {
		const { violations } = await new AxeBuilder({ page: p })
			.include('section[aria-label^="Omen: "]')
			.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
	}
	await card(ben)
		.getByRole('button', { name: /^Use · 4$/ })
		.click();
	await expect(card(ann).getByText('Ben makes something of it: Ilvara.')).toBeVisible();
	await ann.screenshot({ path: info.outputPath('used.png') });
	await next('round');
	// The card of the old omen does not stay for the next one.
	await expect(card(ann)).toHaveCount(0);
	await expect(ann.getByText(/Ben sends an avatar into the world: Ilvara/).first()).toBeAttached();
	await ann.getByLabel('Kind of event').selectOption('fate');
	await expect(ann.getByText(/^Omen: /).first()).toBeVisible();
	await ann.screenshot({ path: info.outputPath('chronicle.png') });
});
