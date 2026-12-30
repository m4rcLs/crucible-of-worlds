import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { begin, command, create, expect, join, person, test } from './fixtures.ts';

const clean = async (page: Page, part = 'main') => {
	const { violations } = await new AxeBuilder({ page })
		.include(part)
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
};
/** A world with a people, a city and a hero, all made in the first turn. */
async function history(page: Page) {
	const map = await page.evaluate(async () => {
		const r = await fetch(`/api/l/${location.pathname.split('/')[2]}/state`);
		const { state } = await r.json();
		const land = state.map.terrain.flatMap((t: string, i: number) => (t === 'grass' ? [i] : []));
		return { land: land as number[], turn: state.order[state.active], me: state.host };
	});
	if (map.turn !== map.me) await command(page, { do: 'skip' });
	const act = async (action: object) => {
		const r = await command(page, { do: 'act', action });
		expect(r).toMatchObject({ ok: true });
	};
	const [here] = map.land;
	await act({
		do: 'createRace',
		kind: 'elf',
		name: 'Aerindi',
		style: 'elven',
		hex: here,
		story: 'They came by night.'
	});
	const race = await page.evaluate(async () => {
		const r = await fetch(`/api/l/${location.pathname.split('/')[2]}/state`);
		return Object.keys((await r.json()).state.races)[0];
	});
	await act({ do: 'commandRace', task: 'city', race, hex: here, name: 'Karadum' });
	await act({ do: 'createAvatar', name: 'Maleth', hex: map.land[9], form: 'demon', calling: 'fighter', align: 0 });
}

test('a new world begins a thousand years after an old one, and both can be read', async ({
	browser,
	server,
	watch
}, info) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server, { viewport: { width: 390, height: 800 }, colorScheme: 'dark' });
	watch(ann);
	watch(ben);
	const first = await create(ann, 'Old Aerd', 'Annabel');
	await command(ann, { do: 'setting', values: [['power.start', 100]] });
	await begin(ann);
	await command(ann, { do: 'setting', values: [] });
	await history(ann);

	// From the old world to the form for a new one.
	await ann.goto(first + '/world');
	await ann.getByRole('button', { name: 'Export', exact: true }).click();
	const download = ann.waitForEvent('download');
	await ann.getByRole('button', { name: 'JSON', exact: true }).click();
	const file = await (await download).path();
	await ann.getByRole('link', { name: 'Begin a new world', exact: true }).click();
	await expect(ann.getByText('Begins a thousand years after Old Aerd.')).toBeVisible();
	await ann.screenshot({ path: info.outputPath('home.png') });
	await ann.getByLabel('Name of the world').fill('New Aerd');
	await ann.getByRole('button', { name: 'Create world' }).click();
	await expect(ann).toHaveURL(/\/l\/\w+$/);
	const second = ann.url();
	await expect(ann.getByText('A thousand years have passed since then.', { exact: false })).toBeVisible();
	await join(ben, second, 'Ben');
	await expect(ben.getByText('Old Aerd', { exact: true })).toBeVisible();
	await clean(ann);

	// Everyone sees the fates, the host changes them.
	for (let i = 0; i < 4; i++) await command(ann, { do: 'advance' });
	const row = (p: Page, name: string) => p.getByRole('listitem').filter({ has: p.getByText(name, { exact: true }) });
	const fate = (p: Page, name: string) => p.getByRole('combobox', { name: `What became of it: ${name}`, exact: true });
	await expect(fate(ann, 'Karadum')).toBeVisible();
	await expect(fate(ben, 'Karadum')).toHaveCount(0);
	await fate(ann, 'Karadum').selectOption('Ruin');
	await expect(row(ben, 'Karadum').getByText(/^Only ruins are left\. They are called /)).toBeVisible();
	await ann.getByRole('button', { name: 'Rename: Karadum', exact: true }).click();
	await ann.getByLabel('Name today: Karadum').fill('Kardun');
	await ann.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(row(ben, 'Karadum').getByText('Only ruins are left. They are called Kardun.')).toBeVisible();
	await fate(ann, 'Maleth').selectOption('Monster');
	await fate(ann, 'Aerindi').selectOption('Has descendants');
	await ann.getByRole('button', { name: 'Roll again: Maleth', exact: true }).click();
	await ann.getByRole('button', { name: 'Changed a lot', exact: true }).click();
	await expect(ann.getByRole('button', { name: 'Changed a lot', exact: true })).toHaveAttribute('aria-pressed', 'true');
	for (const p of [ann, ben]) await clean(p);
	await row(ben, 'Maleth').scrollIntoViewIfNeeded();
	await ann.screenshot({ path: info.outputPath('review.png') });
	await ben.screenshot({ path: info.outputPath('review-phone.png') });

	// Descendants are cheaper and bring their kind and name along.
	await command(ann, { do: 'setting', values: [['power.start', 60]] });
	await command(ann, { do: 'advance' });
	await expect(ann.getByText(/First Age · Round 1/).first()).toBeVisible();
	const dice = ann.getByRole('region', { name: 'Dice of this round', exact: true });
	if (await dice.isVisible()) await dice.getByRole('button', { name: 'Close', exact: true }).click();
	if (!(await ann.getByRole('button', { name: 'End turn', exact: true }).isVisible()))
		await command(ann, { do: 'skip' });
	await ann
		.getByRole('listitem')
		.getByRole('button', { name: /^Create Race \d+$/ })
		.click();
	await ann.getByLabel('Descends from').selectOption({ index: 1 });
	await expect(ann.getByText('Descendants of an old people cost 2 power less, whatever their kind.')).toBeVisible();
	await expect(ann.getByLabel('Kind', { exact: true })).toHaveCount(0);
	await ann.screenshot({ path: info.outputPath('descendants.png') });

	// The time before, for Ben, who never played in the old world.
	await ben.goto(second + '/world#before');
	await expect(ben.getByRole('heading', { name: 'The old chronicle' })).toBeVisible();
	await expect(ben.getByText(/creates a people: Aerindi/)).toBeVisible();
	await expect(ben.getByText('They came by night.')).toBeVisible();
	await expect(ben.locator('body')).not.toContainText('Annabel creates');
	await clean(ben);
	await ben.screenshot({ path: info.outputPath('before-phone.png') });
	await ben.getByRole('link', { name: 'Open the old world' }).click();
	await expect(ben).toHaveURL(first + '/world');
	await expect(ben.getByRole('heading', { name: 'Old Aerd' })).toBeVisible();
	// And back again from the old world.
	await ann.goto(first + '/world');
	await ann.getByRole('button', { name: 'Export', exact: true }).click();
	await ann.getByRole('link', { name: 'Open New Aerd' }).click();
	await expect(ann).toHaveURL(second + '/world');
	await ann.getByRole('button', { name: 'The time before', exact: true }).click();
	await ann.getByRole('button', { name: 'Show on map: Kardun', exact: true }).click();
	await ann.screenshot({ path: info.outputPath('before.png') });

	// The same with a file, and back to a map of its own.
	const cat = await person(browser, server);
	watch(cat);
	await create(cat, 'From a file', 'Cat');
	const choose = cat.waitForEvent('filechooser');
	await cat.getByRole('button', { name: 'Choose a JSON export', exact: true }).click();
	await (await choose).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: readFileSync(file) });
	await expect(cat.getByText('Old Aerd', { exact: true })).toBeVisible();
	await cat.getByRole('button', { name: 'Begin without an old world', exact: true }).click();
	await expect(cat.getByRole('button', { name: 'Choose a JSON export', exact: true })).toBeVisible();
});
