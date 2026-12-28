import { statSync } from 'node:fs';
import { active, begin, create, expect, join, person, test } from './fixtures.ts';

test('the history of a world becomes a film', async ({ browser, server, watch }) => {
	// The recording runs in real time.
	test.setTimeout(120_000);
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);
	// The order is rolled anew every round, so the same player may come twice in a row.
	for (let i = 0; i < 4; i++) {
		const { now } = await active(ann, ben);
		const done = now.waitForResponse((r) => r.url().endsWith('/cmd'));
		await now.getByRole('button', { name: 'End turn', exact: true }).click();
		expect(await (await done).json()).toMatchObject({ ok: true });
		await now.waitForTimeout(300);
	}
	await ann.goto(`${url}/world`);
	await ann.getByRole('button', { name: 'Through time' }).click();
	await ann.getByRole('button', { name: 'Time-lapse' }).click();
	const box = ann.getByRole('dialog', { name: 'Time-lapse' });
	await box.getByRole('button', { name: '15 seconds' }).click();
	const [film] = await Promise.all([
		ann.waitForEvent('download', { timeout: 90_000 }),
		box.getByRole('button', { name: 'Record the film' }).click()
	]);
	expect(film.suggestedFilename()).toMatch(/^Aldermoor\.(mp4|webm)$/);
	expect(statSync(await film.path()).size).toBeGreaterThan(100_000);
	const [picture] = await Promise.all([
		// Every age is drawn in full size first.
		ann.waitForEvent('download', { timeout: 60_000 }),
		box.getByRole('button', { name: 'Pictures of the ages' }).click()
	]);
	expect(picture.suggestedFilename()).toBe('Aldermoor 1.png');
});
