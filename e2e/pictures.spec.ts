import { readFileSync } from 'node:fs';
import { active, begin, create, expect, join, person, test } from './fixtures.ts';

const photo = 'e2e/files/photo.jpg';

test('a picture is confirmed, cropped, shown to everyone and removed', async ({ browser, server, watch }) => {
	test.setTimeout(120_000);
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);
	const { now, other } = await active(ann, ben);
	const id = url.split('/').pop()!;
	const made = await now.evaluate(async (id) => {
		const post = (command: object) =>
			fetch(`/api/l/${id}/cmd`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: crypto.randomUUID(), command })
			}).then((r) => r.json());
		const { state } = await fetch(`/api/l/${id}/state`).then((r) => r.json());
		const hex = state.map.terrain.findIndex((x: string) => x === 'grass');
		return post({ do: 'act', action: { do: 'createRace', kind: 'elf', name: 'Ilvanora', hex } });
	}, id);
	// Not everyone can afford a people in the first age, then the test has nothing to show.
	expect(made).toMatchObject({ ok: true });

	await now.goto(`${url}/world#race:r1`);
	await now.getByRole('button', { name: 'Add a picture' }).click();
	const rules = now.getByRole('dialog', { name: 'Before your first picture' });
	await expect(rules.getByRole('button', { name: 'Choose a picture' })).toBeDisabled();
	await rules.getByRole('checkbox').check();
	const [chooser] = await Promise.all([
		now.waitForEvent('filechooser'),
		rules.getByRole('button', { name: 'Choose a picture' }).click()
	]);
	await chooser.setFiles(photo);
	const crop = now.getByRole('dialog', { name: 'Choose the section' });
	await crop.getByRole('application').press('ArrowLeft');
	await crop.getByRole('slider').fill('2');
	await crop.getByRole('button', { name: 'Save' }).click();
	const shown = now.getByRole('img', { name: 'Picture of Ilvanora' });
	await expect(shown).toBeVisible();

	// What arrives is small, square and holds nothing about the camera.
	expect(readFileSync(photo).includes('SecretCamera')).toBe(true);
	const src = (await shown.getAttribute('src'))!;
	const sent = await now.request.get(server.url + src);
	expect(sent.headers()['content-type']).toMatch(/^image\/(webp|jpeg)$/);
	const body = await sent.body();
	expect(body.includes('SecretCamera')).toBe(false);
	// The frame is visible before the picture in it has arrived.
	await expect
		.poll(() => shown.evaluate((x: HTMLImageElement) => [x.naturalWidth, x.naturalHeight]))
		.toEqual([180, 180]);
	// The untouched photo is refused, and strangers see nothing.
	const raw = await now.request.post(`${server.url}/api/l/${id}/picture/race:r1`, { data: readFileSync(photo) });
	expect(raw.status()).toBe(400);
	const stranger = await person(browser, server);
	expect((await stranger.request.get(server.url + src)).status()).toBe(403);

	await other.goto(`${url}/world#race:r1`);
	await expect(other.getByRole('img', { name: 'Picture of Ilvanora' })).toBeVisible();
	// The button and the picture itself open it large, for everyone.
	const large = other.getByRole('dialog', { name: 'Ilvanora' });
	const big = large.getByRole('img', { name: 'Picture of Ilvanora' });
	await other.getByRole('button', { name: 'Show large', exact: true }).click();
	await expect.poll(async () => (await big.boundingBox())?.width).toBeGreaterThan(400);
	await expect(big).toBeInViewport({ ratio: 1 });
	await other.keyboard.press('Escape');
	await expect(large).toBeHidden();
	// In the list, the picture opens large and the rest of the card still leads to the page.
	await other.getByRole('main').getByRole('button', { name: 'Lore' }).click();
	const small = other.getByRole('button', { name: 'Show the picture of Ilvanora large' });
	await small.click();
	await expect(big).toBeVisible();
	await large.getByRole('button', { name: 'Close' }).click();
	await expect(large).toBeHidden();
	await expect(other).not.toHaveURL(/#race/);
	await other.getByRole('link', { name: 'Ilvanora', exact: true }).click();
	await expect(other).toHaveURL(/#race:r1$/);
	await other.getByRole('button', { name: 'Report the picture' }).click();
	await other.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
	await expect(other.getByRole('dialog')).toBeHidden();

	// Once it is removed, nobody keeps looking at it.
	await other.getByRole('button', { name: 'Show large', exact: true }).click();
	await expect(big).toBeVisible();
	await now.getByRole('button', { name: 'Remove the picture' }).click();
	await expect(large).toBeHidden();
	await expect(shown).toBeHidden();
	await expect(other.getByRole('img', { name: 'Picture of Ilvanora' })).toBeHidden();
	expect((await now.request.get(server.url + src)).status()).toBe(404);
	// The notice comes only once.
	const [again] = await Promise.all([
		now.waitForEvent('filechooser'),
		now.getByRole('button', { name: 'Add a picture' }).click()
	]);
	// A large photo keeps enough pixels for the large view, and the server accepts it.
	const wide = await now.evaluate(() => {
		const c = document.createElement('canvas');
		[c.width, c.height] = [2400, 1600];
		const g = c.getContext('2d')!;
		for (let i = 0; i < 6000; i++) {
			g.fillStyle = `hsl(${(i * 47) % 360} 60% ${30 + (i % 40)}%)`;
			g.fillRect((i * 733) % 2400, (i * 389) % 1600, 90, 60);
		}
		return c.toDataURL('image/jpeg', 0.9).split(',')[1];
	});
	await again.setFiles({ name: 'wide.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(wide, 'base64') });
	await crop.getByRole('button', { name: 'Save' }).click();
	await expect
		.poll(() => shown.evaluate((x: HTMLImageElement) => [x.naturalWidth, x.naturalHeight]))
		.toEqual([1024, 1024]);
});
