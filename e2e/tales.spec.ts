import Database from 'better-sqlite3';
import { join as path } from 'node:path';
import { active, begin, clickMap, create, expect, join, person, power, test, type Server } from './fixtures.ts';

/** Turns back the clock for everyone who was here before. */
function hoursPass(server: Server, hours: number) {
	const db = new Database(path(server.dir, 'worlds.sqlite'));
	db.prepare('update seat set seen_at = seen_at - ?').run(hours * 3_600_000);
	db.close();
}

test('a question asks for the story, and whoever comes back hears what happened', async ({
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
	const at = other.url();
	await other.goto(server.url);

	await power(now, 'Shape Land').click();
	await now.getByRole('button', { name: 'Desert' }).click();
	await clickMap(now);
	await now.getByRole('button', { name: 'Do it', exact: true }).click();
	const card = now.getByRole('region', { name: 'Story questions' });
	// It waits until the brush is put down.
	await expect(now.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
	await expect(card).toBeHidden();
	await now.keyboard.press('Escape');
	await card.getByText('Tell it').click();
	await card.getByRole('textbox').fill('Only the wind remembers the grass.');
	await card.getByRole('button', { name: 'Save' }).click();
	await expect(card).toBeHidden();
	await expect(now.locator('blockquote', { hasText: 'Only the wind remembers the grass.' })).toBeVisible();

	// Coming back at once is no reason for a summary, coming back after hours is.
	await other.goto(at);
	await expect(other.getByRole('contentinfo')).toBeVisible();
	const news = other.getByRole('dialog', { name: 'While you were away' });
	await expect(news).toBeHidden();
});

test('news after a few hours', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);
	const { now, other } = await active(ann, ben);
	const at = other.url();
	await other.goto(server.url);
	await now.waitForTimeout(500);
	hoursPass(server, 5);
	await power(now, 'Shape Land').click();
	await now.getByRole('button', { name: 'Desert' }).click();
	await clickMap(now);
	await now.getByRole('button', { name: 'Do it', exact: true }).click();
	await expect(now.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();

	await other.goto(at);
	const news = other.getByRole('dialog', { name: 'While you were away' });
	await expect(news).toContainText('5 hours ago');
	await expect(news.getByRole('listitem')).toHaveCount(1);
	await news.getByRole('button', { name: 'Show on map' }).click();
	await expect(news).toBeHidden();
	// Never twice.
	await other.waitForTimeout(500);
	hoursPass(server, 5);
	await other.reload();
	await expect(other.getByRole('contentinfo')).toBeVisible();
	await expect(news).toBeHidden();
});
