import { begin, clickMap, create, expect, join, person, power, test } from './fixtures.ts';

test('everyone plays at once, a people begins with a city and changes as a whole', async ({
	browser,
	server,
	watch
}, info) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	for (const name of [/^Everyone plays at once/, /^A people begins with a city/, /^Purify or corrupt a whole people/]) {
		await ann.getByRole('checkbox', { name }).check();
		await expect(ben.getByRole('checkbox', { name })).toBeChecked();
	}
	await begin(ann);

	const done = (p: typeof ann) => p.getByRole('button', { name: 'I’m finished', exact: true });
	const undo = (p: typeof ann) => p.getByRole('button', { name: 'Undo', exact: true });
	await expect(done(ann)).toBeVisible();
	await expect(done(ben)).toBeVisible();
	await expect(ann.getByText('Initiative')).toHaveCount(0);
	await ann.screenshot({ path: info.outputPath('round.png') });

	// Ann founds a people. Its city comes with it.
	await power(ann, 'Create Race').click();
	await ann
		.locator('label', { hasText: /^\s*Kind/ })
		.locator('select')
		.selectOption('elf');
	await ann.getByRole('textbox', { name: 'Name', exact: true }).fill('Ilvanora');
	await ann.getByRole('textbox', { name: /^Name of the first city/ }).fill('Sildor');
	await clickMap(ann, 0.5, 0.6);
	await ann.screenshot({ path: info.outputPath('people.png') });
	await ann.getByRole('button', { name: 'Do it', exact: true }).click();
	await expect(ben.getByText(/found the city Sildor/).first()).toBeAttached();
	await expect(undo(ann)).toBeEnabled();

	// Meanwhile Ben corrupts all of it, and from then on Ann cannot simply undo.
	await expect(undo(ben)).toBeDisabled();
	await power(ben, 'Corrupt').click();
	await ben.getByLabel('Target').selectOption({ label: 'Ilvanora' });
	await ben.getByRole('checkbox', { name: /^Its cities and orders change too \(2\)/ }).check();
	await ben.screenshot({ path: info.outputPath('corrupt.png') });
	await ben.getByRole('button', { name: 'Do it', exact: true }).click();
	await expect(ann.getByText(/Ben corrupts Ilvanora, together with Sildor and/).first()).toBeAttached();
	await expect(undo(ann)).toBeDisabled();
	await expect(undo(ben)).toBeEnabled();

	// Finishing waits for the others, and one can change one's mind.
	await done(ann).click();
	const bar = ann.getByRole('contentinfo');
	await expect(bar).toContainText('Still playing:');
	await expect(bar).toContainText('Ben');
	await ann.screenshot({ path: info.outputPath('finished.png') });
	await expect(ben.getByRole('list', { name: 'Players' }).getByLabel('Finished')).toHaveCount(1);
	await ann.getByRole('button', { name: 'Keep playing', exact: true }).click();
	await done(ann).click();
	await done(ben).click();
	await expect(ann.getByText(/First Age · Round 2/).first()).toBeVisible();
	await expect(done(ann)).toBeVisible();
	await expect(done(ben)).toBeVisible();
});
