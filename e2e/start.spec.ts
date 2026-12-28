import { expect, person, test } from './fixtures.ts';

test('whoever is faster than the page loses nothing', async ({ browser, server, watch }) => {
	const page = await person(browser, server);
	watch(page);
	// A slow connection: the page is there, its scripts are not.
	let arrive = () => {};
	const scripts = new Promise<void>((r) => (arrive = r));
	await page.route('**/_app/immutable/**/*.js', async (r) => {
		await scripts;
		await r.continue();
	});
	await page.goto('/', { waitUntil: 'commit' });
	const create = page.getByRole('button', { name: 'Create world' });
	await page.getByLabel('Name of the world').fill('Aldermoor');
	await page.getByLabel('Your name').fill('Ann');
	await expect(create).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Join' })).toBeDisabled();
	await page.getByLabel('Your name').press('Enter');
	await expect(page).toHaveURL(`${server.url}/`);

	arrive();
	await expect(create).toBeEnabled();
	await expect(page.getByLabel('Name of the world')).toHaveValue('Aldermoor');
	await create.click();
	await expect(page).toHaveURL(/\/l\/\w+$/);
	await expect(page.getByText('Aldermoor').first()).toBeVisible();
	await expect(page.getByRole('contentinfo').getByText('Ann', { exact: true })).toBeVisible();
});
