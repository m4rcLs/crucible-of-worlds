import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, person, test } from './fixtures.ts';

/** What a screen reader or a keyboard would stumble over. */
async function clean(page: Page) {
	const { violations } = await new AxeBuilder({ page }).analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** No part of the page is wider than the screen. */
const fits = (page: Page) =>
	expect
		.poll(() =>
			page.evaluate(() =>
				Math.max(
					...[document.documentElement, ...document.querySelectorAll('main, dialog[open] *')].map((x) =>
						getComputedStyle(x).overflowX === 'visible' && x !== document.documentElement
							? 0
							: x.clientWidth && !x.matches('input, select, .sr-only, .truncate')
								? x.scrollWidth - x.clientWidth
								: 0
					)
				)
			)
		)
		.toBeLessThanOrEqual(0);

test('a group plays on paper around one screen', async ({ browser, server, watch }, info) => {
	test.setTimeout(150_000);
	const table = await person(browser, server, { viewport: { width: 1280, height: 800 } });
	watch(table);
	const shot = (name: string, page = table) => page.screenshot({ path: info.outputPath(`${name}.png`) });

	await table.goto('/');
	await table.getByLabel('Name of the world').fill('Papermoor');
	await table.getByLabel('Your name').fill('Ann');
	await table.getByRole('radio', { name: /At the table, on paper/ }).check();
	await shot('home');
	await button(table, 'Create world').click();
	await expect(table.getByRole('heading', { name: 'Who sits at the table?' })).toBeVisible();
	for (const name of ['Ben', 'Cleo']) {
		await table.getByLabel('Add a player').fill(name);
		await button(table, 'Add').click();
		await expect(table.getByRole('listitem').getByText(name, { exact: true })).toBeVisible();
	}
	await button(table, 'Add an NPC god').click();
	await table.getByLabel('Name of the god').fill('Gor');
	await table.getByLabel('Temperament').selectOption('Shaper');
	await button(table, 'Add an NPC god').click();
	await expect(table.getByText('NPC god, Shaper').first()).toBeVisible();
	for (const x of [/^Secret gods/, /^Bonus objectives/, /^Table of events/])
		await table.getByRole('checkbox', { name: x }).check();
	await shot('setup');
	await clean(table);
	await button(table, 'Begin the world').click();

	// The dice of the table: a few are typed, the app rolls the rest.
	await expect(table.getByRole('heading', { name: 'Roll the dice!' })).toBeVisible();
	await expect(button(table, 'End turn')).toBeDisabled();
	await button(table, 'Dice').click();
	const dice = table.getByRole('dialog', { name: 'Dice of this round' });
	await dice.getByRole('group', { name: 'Eyes' }).getByRole('button', { name: '6', exact: true }).click();
	for (const key of '6111166') await table.keyboard.press(key);
	// Ann and Gor have the most, so the order begins with a tie between them.
	for (const key of '66212266') await table.keyboard.press(key);
	await expect(dice.getByText(/^A tie!/)).toBeVisible();
	await shot('dice');
	await clean(table);
	// Ann wins it, whatever the app rolls for the last die of Gor.
	for (const key of '6616') await table.keyboard.press(key);
	await table.keyboard.press('Backspace');
	await button(table, 'Let the app roll the rest').click();
	await expect(dice).toBeHidden();
	const players = table.getByRole('list', { name: 'Players' }).getByRole('listitem');
	await expect(players).toHaveCount(4);
	await expect(table.getByTestId('time')).toHaveText(/First Age · Round 1 · Year 0/);

	/** Goes on until it is this player's turn. */
	const until = async (name: string) => {
		for (let i = 0; i < 4; i++) {
			if (await table.getByRole('heading', { name, level: 2, exact: true }).isVisible()) return;
			const now = await table.locator('.turn h2').innerText();
			await button(table, 'End turn').click();
			await expect(table.locator('.turn h2')).not.toHaveText(now);
		}
		throw new Error(`It is never the turn of ${name}`);
	};
	await until('Ann');
	await shot('turn');
	await clean(table);

	// An action in a few taps: power, name, record.
	await button(table, 'Action').click();
	await table
		.getByRole('dialog')
		.getByRole('button', { name: /^Create Race/ })
		.click();
	const deed = table.getByRole('dialog', { name: 'Create Race · Ann' });
	await deed.getByLabel('Name', { exact: true }).fill('Karun');
	await deed.getByLabel(/^What are they/).fill('Dwarves');
	await expect(deed.getByText(/power short/)).toBeVisible();
	await shot('deed');
	await clean(table);
	await deed.getByRole('button', { name: /^Record/ }).click();
	await expect(table.getByText('Ann creates a people: Karun (Dwarves).').first()).toBeVisible();

	// The only people is chosen by itself.
	await button(table, 'Action').click();
	await table
		.getByRole('dialog')
		.getByRole('button', { name: /^Command Race/ })
		.click();
	const command = table.getByRole('dialog', { name: 'Command Race · Ann' });
	await expect(command.getByRole('button', { name: 'Karun', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await command.getByLabel('Name', { exact: true }).fill('Karhold');
	await command.getByText('More: player, price, place, story').click();
	await command.getByLabel('Cost').fill('3');
	await command.getByLabel('Place', { exact: true }).fill('by the black lake');
	await command.getByRole('button', { name: /^Record/ }).click();
	const entry = table
		.getByRole('listitem')
		.filter({ hasText: 'Karun found the city Karhold. Where: by the black lake.' });
	await expect(entry).toBeVisible();

	// Corrected afterwards.
	await entry.getByRole('button', { name: 'Details' }).click();
	await entry.getByLabel('Name', { exact: true }).fill('Karheim');
	await shot('fix');
	await clean(table);
	await button(table, 'Correct').click();
	await expect(table.getByText('Karun found the city Karheim. Where: by the black lake.').first()).toBeVisible();
	await button(table, 'Undo').click();
	await expect(table.getByText('Karun found the city Karhold. Where: by the black lake.').first()).toBeVisible();

	// The tally sheet and the objectives.
	const tally = table.getByRole('region', { name: 'Tally sheet' });
	await tally
		.getByRole('button', { name: /^\d marks?: / })
		.first()
		.click();
	await expect(tally.getByRole('listitem').first()).toContainText(/[1-9]/);
	await table
		.getByRole('button', { name: /^Fulfil/ })
		.first()
		.click();
	await table.locator('[data-goal]').getByRole('button', { name: 'Fulfil', exact: true }).click();
	await expect(table.getByText('with your next dice', { exact: false }).first()).toBeVisible();

	// The table says what the NPC god does.
	await until('Gor');
	await button(table, 'Roll for Gor').click();
	const oracle = table.getByRole('dialog', { name: 'Gor · Shaper' });
	await oracle.getByRole('button', { name: /^6 ?Shape Land/ }).click();
	await shot('oracle');
	await clean(table);
	await oracle.getByRole('button', { name: /^Continue/ }).click();
	await table
		.getByRole('dialog', { name: 'Shape Land · Gor' })
		.getByRole('button', { name: /^Record/ })
		.click();
	await expect(table.getByText('Gor shapes land.').first()).toBeVisible();
	await expect(table.getByText('1 of at most 3 actions').first()).toBeVisible();

	// A phone goes on with the seat of somebody at the table, and only reads and tells.
	const phone = await person(browser, server, { viewport: { width: 390, height: 800 } });
	watch(phone);
	await phone.goto(table.url());
	await expect(phone.getByRole('heading', { name: 'Which one are you?' })).toBeVisible();
	await shot('join', phone);
	await clean(phone);
	await button(phone, 'Ben').click();
	await expect(phone.getByRole('heading', { name: 'Gor' })).toBeVisible();
	await expect(table.getByText('Ben now has a device of their own at the table.').first()).toBeVisible();
	await expect(button(phone, 'End turn')).toHaveCount(0);
	await fits(phone);
	const land = phone.getByRole('listitem').filter({ hasText: 'Gor shapes land.' });
	await land.getByRole('button', { name: 'Details' }).click();
	await land.getByRole('textbox', { name: 'Story' }).fill('The hills woke up.');
	await land.getByRole('button', { name: 'Save' }).click();
	await expect(table.getByText('The hills woke up.').first()).toBeVisible();
	await shot('phone', phone);
	await clean(phone);

	// A photo of the drawn map, whole and without anything about the camera.
	await button(table, 'Add a photo').click();
	const rules = table.getByRole('dialog', { name: 'Before your first picture' });
	await rules.getByRole('checkbox').check();
	const [chooser] = await Promise.all([
		table.waitForEvent('filechooser'),
		rules.getByRole('button', { name: 'Choose a picture' }).click()
	]);
	await chooser.setFiles('e2e/files/photo.jpg');
	const photo = phone.getByRole('img', { name: 'The drawn map · First Age' });
	await expect(photo).toBeVisible();
	const sent = await phone.request.get(server.url + (await photo.getAttribute('src')));
	expect((await sent.body()).includes('SecretCamera')).toBe(false);
	expect(readFileSync('e2e/files/photo.jpg').includes('SecretCamera')).toBe(true);
	await expect.poll(() => photo.evaluate((x: HTMLImageElement) => x.naturalWidth / x.naturalHeight)).not.toBe(1);
	await button(table, /^Show large: The drawn map/).click();
	await expect(table.getByRole('dialog', { name: 'The drawn map · First Age' })).toBeVisible();
	await table.keyboard.press('Escape');

	// The second round, with the table of events.
	while (await button(table, 'End turn').isEnabled()) {
		const now = await table.locator('.turn h2').innerText();
		await button(table, 'End turn').click();
		await expect(table.locator('.turn h2')).not.toHaveText(now);
	}
	await expect(table.getByRole('heading', { name: 'Next round: roll the dice!' })).toBeVisible();
	await button(table, 'Dice').click();
	await button(table, 'Let the app roll').click();
	await expect(table.getByTestId('time')).toHaveText(/Round 2/);
	await button(table, 'Table of events').click();
	const fate = table.getByRole('dialog', { name: 'Table of events' });
	await fate.getByRole('button', { name: 'What happens?' }).click();
	await fate.getByRole('button', { name: /^9 ?/ }).click();
	await shot('events');
	await clean(table);
	await fate.getByRole('button', { name: 'Record' }).click();
	await expect(table.getByText(/^Event: /).first()).toBeVisible();

	// Something without a price.
	await button(table, 'Action').click();
	await button(table, 'Something else happens').click();
	await table.getByRole('dialog').getByLabel('What happens?').fill('The candle went out.');
	await button(table, 'Record').click();
	await expect(table.getByText('The candle went out.').first()).toBeVisible();

	// The end of the age.
	while (await button(table, 'End turn').isEnabled()) {
		const now = await table.locator('.turn h2').innerText();
		await button(table, 'End turn').click();
		await expect(table.locator('.turn h2')).not.toHaveText(now);
	}
	await button(table, 'End the age').click();
	const age = table.getByRole('dialog', { name: 'End the age' });
	await age.getByLabel('God of: Ann').selectOption({ index: 1 });
	await shot('age');
	await clean(table);
	await button(age as unknown as Page, 'End the age').click();
	await expect(table.getByTestId('time')).toHaveText(/Second Age/);

	// The world book shows the photo instead of a map.
	await table.getByRole('link', { name: 'World book' }).click();
	await expect(table.getByRole('img', { name: 'The drawn map · First Age' })).toBeVisible();
	await shot('book');
	await clean(table);
	for (const tab of ['Lore', 'Ties', 'Numbers', 'Export'])
		await table.getByRole('button', { name: tab, exact: true }).click();
	await expect(table.getByRole('button', { name: 'PNG' })).toHaveCount(0);
});

test('one phone is enough for a whole world, up to the epilogue', async ({ browser, server, watch }, info) => {
	const page = await person(browser, server, { viewport: { width: 360, height: 740 }, locale: 'de-DE' });
	watch(page);
	await page.goto('/');
	await page.getByLabel('Name der Welt').fill('Papiermoor');
	await page.getByLabel('Dein Name').fill('Ann');
	await page.getByRole('radio', { name: /Am Tisch, auf Papier/ }).check();
	await button(page, 'Welt erschaffen').click();
	await page.getByLabel('Spieler hinzufügen').fill('Maximiliane von der Heide');
	await button(page, 'Hinzufügen').click();
	await page.getByRole('checkbox', { name: /^Geheime Götter/ }).check();
	await fits(page);
	await button(page, 'Die Welt beginnen').click();
	for (let age = 0; age < 3; age++) {
		await button(page, 'Würfel').click();
		await button(page, 'Die App würfeln lassen').click();
		await expect(page.getByTestId('time')).toHaveText(new RegExp(`Runde ${age + 1} `));
		await fits(page);
		if (!age) {
			await page.screenshot({ path: info.outputPath('phone.png') });
			await clean(page);
			await page.getByRole('button', { name: /^\d Marken?: Auralon/ }).click();
			await button(page, 'Aktion').click();
			await fits(page);
			await page.screenshot({ path: info.outputPath('powers.png') });
			await page.keyboard.press('Escape');
		}
		for (let i = 0; i < 2; i++) {
			const now = await page.locator('.turn h2').innerText();
			await button(page, 'Zug beenden').click();
			await expect(page.locator('.turn h2')).not.toHaveText(now);
		}
		const end = age < 2 ? 'Zeitalter beenden' : 'Geschichte der Welt beenden';
		await button(page, end).click();
		const dialog = page.getByRole('dialog', { name: end });
		await dialog.getByLabel('Gott von: Maximiliane von der Heide').selectOption({ index: 1 });
		await dialog.getByRole('button', { name: end }).click();
		await expect(dialog).toBeHidden();
	}
	// Whoever holds the phone writes down what the other one says.
	await page.getByRole('link', { name: 'Epilog' }).click();
	await expect(page).toHaveURL(/world#epilogue$/);
	await expect(page.getByText('Maximiliane von der Heide', { exact: true })).toBeVisible();
	await page.getByRole('textbox').first().fill('Und das Meer kam zurück.');
	await page.screenshot({ path: info.outputPath('epilogue.png') });
	await clean(page);
	await button(page, 'Erzählen').click();
	await expect(page.locator('blockquote')).toContainText('Und das Meer kam zurück.');
	await expect(page.locator('blockquote')).toContainText('Maximiliane von der Heide');
});
