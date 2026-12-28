import { active, begin, command, create, expect, join, person, test } from './fixtures.ts';

test('names are suggested after @, become links and follow a new name', async ({ browser, server, watch }) => {
	const ann = await person(browser, server);
	const ben = await person(browser, server);
	watch(ann);
	watch(ben);
	const url = await create(ann, 'Aldermoor', 'Ann');
	await join(ben, url, 'Ben');
	await begin(ann);
	const { now, other } = await active(ann, ben);
	const load = () => now.evaluate(() => fetch(`/api/l/${location.pathname.split('/')[2]}/state`).then((r) => r.json()));
	const { map } = (await load()).state;
	const hex = map.terrain.indexOf('grass');
	expect(
		await command(now, { do: 'act', action: { do: 'createRace', kind: 'elf', name: 'Aerindi', hex } })
	).toMatchObject({ ok: true });

	// The question about the new people is answered with a link, chosen by keyboard.
	const card = now.getByRole('region', { name: 'Story questions' });
	await card.getByText('Tell it').click();
	const answer = card.getByRole('textbox');
	await answer.pressSequentially('Only the @aer');
	const options = card.getByRole('listbox', { name: 'Names of this world' }).getByRole('option');
	await expect(options.first()).toContainText('Aerindi');
	await now.keyboard.press('Escape');
	await expect(options).toHaveCount(0);
	await expect(card).toBeVisible();
	await answer.pressSequentially(' and @aeri');
	await expect(options.first()).toHaveAttribute('aria-selected', 'true');
	await now.keyboard.press('Enter');
	await expect(answer).toHaveValue(/ and @Aerindi $/);
	await answer.pressSequentially('know.');
	await card.getByRole('button', { name: 'Save' }).click();
	const story = other.locator('blockquote', { hasText: 'Only the @aer and Aerindi know.' });
	await expect(story).toBeVisible();

	// In the chat with the mouse. The field is one line, and Enter sends once nothing is suggested.
	await other.getByRole('tab', { name: 'Chat' }).click();
	const chat = other.getByLabel('Write a message');
	await chat.pressSequentially('Beware of @Aer');
	await other.getByRole('listbox', { name: 'Names of this world' }).getByRole('option').first().click();
	await expect(chat).toHaveValue(/^Beware of @Aerindi/);
	await chat.press('Enter');
	await expect(chat).toHaveValue('');

	const { state } = await load();
	const ref = { t: 'race', id: Object.keys(state.races)[0] };
	expect(await command(now, { do: 'describe', ref, name: 'Aerindor' })).toMatchObject({ ok: true });
	await other.getByRole('log').getByRole('link', { name: 'Aerindor' }).click();
	await expect(other).toHaveURL(/\/world#race:r\d+$/);
	await expect(other.getByRole('heading', { name: 'Aerindor' })).toBeVisible();
	// The page of the people lists the story that speaks of it.
	await expect(other.locator('blockquote', { hasText: 'and Aerindor know.' })).toBeVisible();
});
