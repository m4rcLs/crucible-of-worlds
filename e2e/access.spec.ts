import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { begin, command, create, expect, myTurn, person, power, test, visitor } from './fixtures.ts';

test('a private link continues on another device', async ({ browser, server, watch }) => {
	const desk = await person(browser, server);
	const phone = await person(browser, server);
	watch(phone);
	const url = await create(desk, 'Aldermoor', 'Ann');
	const id = url.split('/').pop()!;
	await phone.goto(url);
	await expect(phone.getByRole('button', { name: 'Join' })).toBeVisible();
	const { token } = await desk.evaluate((x) => fetch(`/api/l/${x}/link`).then((r) => r.json()), id);
	await phone.goto(`${url}#k=${token}`);
	await phone.reload();
	await expect(phone.getByRole('contentinfo').getByText('Ann')).toBeVisible();
	// The key must not stay in the address bar.
	expect(phone.url()).not.toContain(token);
});

test('a link for readers shows the world but changes nothing', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const guest = await person(browser, server);
	watch(guest);
	await create(ann, 'Aldermoor', 'Ann');
	await begin(ann);
	await ann.getByRole('button', { name: 'Menu' }).click();
	await ann.getByRole('tab', { name: 'Links' }).click();
	await ann.getByRole('button', { name: 'Create link' }).click();
	const link = await ann.getByLabel('Link for readers', { exact: true }).inputValue();
	await guest.goto(link);
	await expect(guest.getByRole('heading', { name: 'Aldermoor' })).toBeVisible();
	await guest.getByRole('button', { name: 'Through time' }).click();
	await expect(guest.getByRole('slider')).toBeVisible();
	await guest.getByRole('button', { name: 'Export' }).click();
	const file = guest.waitForEvent('download');
	await guest.getByRole('button', { name: 'Markdown' }).click();
	expect((await file).suggestedFilename()).toMatch(/\.md$/);
	const picture = guest.waitForEvent('download');
	await guest.getByRole('button', { name: 'PNG' }).click();
	expect((await picture).suggestedFilename()).toMatch(/\.png$/);
	await guest.goto(guest.url().replace('/world', ''));
	expect(await command(guest, { do: 'endTurn' })).not.toMatchObject({ ok: true });
});

test('strangers and other sites get nothing', async ({ browser, server }) => {
	const ann = await person(browser, server);
	const url = await create(ann, 'Aldermoor', 'Ann');
	const id = url.split('/').pop()!;
	const stranger = await browser.newContext(visitor(server));
	for (const path of ['state', 'history', 'stream', 'link', 'push', 'webhook', 'picture/race:r1'])
		expect((await stranger.request.get(`/api/l/${id}/${path}`)).status(), path).toBe(403);
	for (const path of ['cmd', 'chat', 'report', 'webhook', 'push', 'rejoin', 'pictures', 'picture/race:r1'])
		expect((await stranger.request.post(`/api/l/${id}/${path}`, { data: {} })).status(), path).toBeGreaterThanOrEqual(
			400
		);
	expect((await stranger.request.delete(`/api/l/${id}`)).status()).toBe(403);
	expect((await stranger.request.get('/api/l/unknown/state')).status()).toBe(404);

	// The player's own cookie does not help another site.
	const forged = await ann.context().request.post(`/api/l/${id}/cmd`, {
		headers: { origin: 'https://evil.example', 'content-type': 'text/plain' },
		data: '{"command":{"do":"rename","name":"Hacked"}}'
	});
	expect(forged.status()).toBe(403);
	const [cookie] = (await ann.context().cookies()).filter((c) => c.name.startsWith('cow_'));
	expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

	// Internal commands and nonsense are refused, and too many requests as well.
	for (const c of [{ do: 'timeout' }, { do: 'join' }, { do: '__proto__' }, { do: 'constructor' }, {}, null])
		expect(await command(ann, c as object), JSON.stringify(c)).toMatchObject({ ok: false });
	const many = await Promise.all(
		Array.from({ length: 80 }, () => ann.context().request.post(`/api/l/${id}/cmd`, { data: { command: {} } }))
	);
	expect(many.some((r) => r.status() === 429)).toBe(true);
	const head = (await ann.context().request.get('/')).headers();
	expect(head['content-security-policy']).toContain("frame-ancestors 'none'");
	expect(head['x-content-type-options']).toBe('nosniff');
});

test('one address cannot flood the server with worlds, and is told so', async ({ browser, server }) => {
	const page = await person(browser, server);
	const make = () => page.context().request.post('/api/lobbies', { data: { name: 'Flood', player: 'Ann' } });
	for (let i = 0; i < 12; i++) expect((await make()).status(), `world ${i + 1}`).toBeLessThan(300);
	expect((await make()).status()).toBe(429);
	await page.goto('/');
	await page.getByLabel('Name of the world').fill('One more');
	await page.getByLabel('Your name').fill('Ann');
	await page.getByRole('button', { name: 'Create world' }).click();
	await expect(page.getByText('That was a bit fast')).toBeVisible();
	await expect(page.getByLabel('Name of the world')).toHaveValue('One more');
	// Others are not affected.
	await create(await person(browser, server), 'Aldermoor', 'Ben');
});

test('a full game can be played on a phone', async ({ browser, server, watch, browserName }) => {
	const page = await person(browser, server, {
		viewport: { width: 375, height: 740 },
		hasTouch: true,
		...(browserName === 'chromium' ? { isMobile: true } : {})
	});
	watch(page);
	await create(page, 'Pocket world', 'Ann');
	await command(page, {
		do: 'setting',
		values: [
			['map.w', 24],
			['map.h', 16]
		]
	});
	await begin(page);
	await page.getByRole('button', { name: 'Powers' }).click();
	await power(page, 'Shape Land').click();
	await page.getByRole('button', { name: 'Map', exact: true }).click();
	const box = (await page.locator('canvas').first().boundingBox())!;
	await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
	await page.getByRole('button', { name: /^Do it/ }).click();
	await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
	await myTurn(page).click();
	await expect(page.getByText(/Round 2/).first()).toBeVisible();
	const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
	expect(wide).toBeLessThanOrEqual(0);
});

async function faults(page: Page, where: string) {
	const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
	return r.violations.map(
		(v) =>
			`${where}: ${v.id} – ${v.nodes
				.slice(0, 4)
				.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`)
				.join(' | ')}`
	);
}
for (const scheme of ['light', 'dark'] as const)
	test.describe(`no accessibility faults, ${scheme}`, () => {
		test('pages', async ({ browser, server }) => {
			const page = await person(browser, server, { colorScheme: scheme });
			const all: string[] = [];
			for (const path of ['/', '/help', '/table', '/credits', '/privacy', '/imprint']) {
				await page.goto(path);
				all.push(...(await faults(page, path)));
			}
			expect(all).toEqual([]);
		});
		test('statistics', async ({ browser, server }) => {
			const page = await person(browser, server, { colorScheme: scheme });
			await create(page, 'Aldermoor', 'Ann');
			await begin(page);
			await page.goto('/statistics');
			await expect(page.getByRole('heading', { name: 'What the lands are made of' })).toBeVisible();
			expect(await faults(page, 'statistics')).toEqual([]);
		});
		test('set-up', async ({ browser, server }) => {
			const page = await person(browser, server, { colorScheme: scheme });
			await create(page, 'Aldermoor', 'Ann');
			const all: string[] = [];
			for (const phase of ['Gather', 'Palette', 'Races', 'Lands', 'Map']) {
				await expect(page.getByRole('heading', { name: phase, level: 2 })).toBeVisible();
				all.push(...(await faults(page, phase)));
				await command(page, { do: 'advance' });
			}
			expect(all).toEqual([]);
		});
		test('game', async ({ browser, server }) => {
			const page = await person(browser, server, { colorScheme: scheme });
			const url = await create(page, 'Aldermoor', 'Ann');
			await begin(page);
			const all = await faults(page, 'game');
			await power(page, 'Shape Land').click();
			all.push(...(await faults(page, 'form')));
			await page.getByRole('button', { name: 'Menu' }).click();
			await expect(page.getByRole('dialog')).toBeVisible();
			all.push(...(await faults(page, 'menu')));
			await page.goto(`${url}/world`);
			await expect(page.getByRole('button', { name: 'Through time' })).toBeVisible();
			all.push(...(await faults(page, 'world book')));
			expect(all).toEqual([]);
		});
		test('questions, ties, pictures and film', async ({ browser, server }) => {
			const page = await person(browser, server, { colorScheme: scheme });
			const url = await create(page, 'Aldermoor', 'Ann');
			await begin(page);
			const hex = await page.evaluate(async () => {
				const { state } = await fetch(`/api/l/${location.pathname.split('/')[2]}/state`).then((r) => r.json());
				return state.map.terrain.findIndex((x: string) => x === 'grass');
			});
			expect(
				await command(page, { do: 'act', action: { do: 'createRace', kind: 'elf', name: 'Ilvanora', hex } })
			).toMatchObject({ ok: true });
			await page.getByText('Tell it').click();
			const all = await faults(page, 'question');
			await page.goto(`${url}/world#race:r1`);
			await page.getByRole('button', { name: 'Add a picture' }).click();
			await expect(page.getByRole('dialog', { name: 'Before your first picture' })).toBeVisible();
			all.push(...(await faults(page, 'notice')));
			await page.keyboard.press('Escape');
			await command(page, { do: 'endTurn' });
			await page.getByRole('button', { name: 'Ties' }).click();
			await expect(page.getByRole('link', { name: /^Ilvanora/ })).toBeVisible();
			await expect(page.getByRole('slider')).toBeVisible();
			all.push(...(await faults(page, 'ties')));
			await page.getByRole('button', { name: 'Through time' }).click();
			await page.getByRole('button', { name: 'Time-lapse' }).click();
			all.push(...(await faults(page, 'film')));
			expect(all).toEqual([]);
		});
	});
