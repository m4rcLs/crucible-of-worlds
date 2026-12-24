import { begin, create, expect, person, test } from './fixtures.ts';

test('everyone can see the numbers of all worlds, but nothing about a single one', async ({
	browser,
	server,
	watch
}) => {
	const ann = await person(browser, server);
	const guest = await person(browser, server);
	watch(guest);
	const url = await create(ann, 'Aldermoor', 'Annabeth');
	await begin(ann);
	await guest.goto('/');
	await guest.getByRole('link', { name: 'Statistics' }).click();
	await expect(guest.getByRole('heading', { name: 'All worlds in numbers' })).toBeVisible();
	await expect(guest.getByRole('heading', { name: 'Rounds per world' })).toBeVisible();
	await expect(guest.getByRole('heading', { name: 'Alignment' })).toBeVisible();
	const all = await (await guest.request.get(new URL('/statistics', url).href)).text();
	for (const x of ['Aldermoor', 'Annabeth', url.split('/').pop()!]) expect(all).not.toContain(x);
	// The page never becomes wider than a phone.
	await guest.setViewportSize({ width: 360, height: 760 });
	expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
