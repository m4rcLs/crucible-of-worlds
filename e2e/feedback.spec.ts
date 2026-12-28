import Database from 'better-sqlite3';
import { join as path } from 'node:path';
import { active, begin, clickMap, command, create, expect, join, person, power, test } from './fixtures.ts';

test('taking something back starts nothing anew for the others, and an objection is told', async ({
	browser,
	server,
	watch
}) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);
	const { now, other } = await active(ann, ben);
	// Both have been here for two hours.
	const db = new Database(path(server.dir, 'worlds.sqlite'));
	db.prepare('update seat set seen_at = seen_at - ?').run(7_200_000);
	db.close();
	const loaded: string[] = [];
	other.on('request', (r) => r.url().endsWith('/state') && loaded.push(r.url()));
	const shape = (terrain: string, hex: number) =>
		command(now, { do: 'act', action: { do: 'shapeLand', terrain, hexes: [hex], size: 3 } });

	await shape('desert', 40);
	await expect(other.getByText(/into Desert/)).toBeVisible();
	await now.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(other.getByText(/into Desert/)).toBeHidden();

	await shape('swamp', 90);
	const entry = other.getByRole('listitem').filter({ hasText: /into Swamp/ });
	await expect(entry.locator('time')).toBeVisible();
	await entry.getByRole('button', { name: 'Details' }).click();
	await other.getByRole('button', { name: 'Object', exact: true }).click();
	const vote = now.getByRole('listitem').filter({ hasText: 'Take back an action' });
	await expect(vote).toContainText('into Swamp');
	await vote.getByRole('button', { name: 'Yes', exact: true }).click();
	for (const p of [now, other])
		await expect(
			p.getByRole('listitem').filter({ hasText: /The objection of \w+ succeeds\. Taken back: .*into Swamp/ })
		).toBeVisible();
	await expect(other.getByRole('dialog')).toBeHidden();
	expect(loaded).toEqual([]);
});

test('single hexes can be freed again, and a place knows its stories', async ({ browser, server, watch }) => {
	const page = await person(browser, server);
	watch(page);
	await create(page, 'Aldermoor', 'Ann');
	await begin(page);
	await power(page, 'Shape Land').click();
	await page.getByRole('button', { name: 'Desert' }).click();
	await page.getByLabel('Choose single hexes').check();
	const count = page.getByRole('status').filter({ hasText: 'chosen' });
	await expect(count).toHaveText('0 of 3 chosen');
	await clickMap(page);
	await expect(count).toHaveText('1 of 3 chosen');
	await clickMap(page, 0.1, 0.1);
	await expect(count).toHaveText('1 of 3 chosen');
	await clickMap(page);
	await expect(count).toHaveText('0 of 3 chosen');
	await clickMap(page);
	await page.getByRole('button', { name: 'Do it', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
	await page.keyboard.press('Escape');

	const card = page.getByRole('region', { name: 'Story questions' });
	const question = (await card.locator('.text-lg').textContent())!.trim();
	await card.getByText('Tell it').click();
	await card.getByRole('textbox').fill('Only the wind knows.');
	await card.getByRole('button', { name: 'Save' }).click();
	await expect(page.locator('blockquote')).toContainText(question);

	await clickMap(page);
	const told = page.getByRole('region', { name: 'Stories of this place' });
	await expect(told).toContainText(question);
	await expect(told).toContainText('Only the wind knows.');
	await clickMap(page);
	await expect(told).toBeHidden();
	await expect(page.getByText('Choose a hex on the map to see what is there.')).toBeVisible();
});

test('landscape and climate are proposed side by side', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	for (let i = 0; i < 3; i++) await command(ann, { do: 'advance' });
	await ann.getByLabel('Terrain at the start').selectOption('forest');
	await ben.getByLabel('Climate at the start').selectOption('rain');
	await ben.getByLabel('Terrain at the start').selectOption('swamp');
	const votes = ben.getByRole('region', { name: 'Votes' });
	await expect(votes.getByText('With which landscape does the world begin?')).toBeVisible();
	await expect(votes.getByRole('button', { name: /^Swamp\s*1$/ })).toHaveAttribute('aria-pressed', 'true');
	await expect(votes.getByText('The world begins as: Rain')).toBeVisible();
	await votes.getByRole('button', { name: /^Forest\s*1$/ }).click();
	await expect(ann.getByLabel('Terrain at the start')).toHaveValue('forest');
	await expect(votes.getByText('The world begins as: Rain')).toBeVisible();
});
