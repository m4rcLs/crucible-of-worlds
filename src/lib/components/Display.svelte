<script lang="ts">
	import { prefs, type Theme } from '#lib/client/prefs.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { locale, t } from '#lib/i18n.ts';
	import { setLocale } from '#lib/paraglide/runtime.js';
	import Modal from './Modal.svelte';
</script>

{#snippet choice(name: string, now: string, list: [string, string][], set: (v: string) => void)}
	<fieldset class="mb-4">
		<legend class="label">{name}</legend>
		<div class="flex flex-wrap gap-2">
			{#each list as [v, text] (v)}<button
					type="button"
					class="btn small"
					aria-pressed={now === v}
					onclick={() => set(v)}
				>
					{text}
				</button>{/each}
		</div>
	</fieldset>
{/snippet}

<Modal bind:open={ui.display} title={t('display')}>
	{@render choice(
		t('language'),
		locale(),
		[
			['en', 'English'],
			['de', 'Deutsch']
		],
		(v) => v !== locale() && setLocale(v as 'en')
	)}
	{@render choice(
		t('theme'),
		prefs.theme,
		[
			['auto', t('theme_auto')],
			['light', t('theme_light')],
			['dark', t('theme_dark')]
		],
		(v) => prefs.setTheme(v as Theme)
	)}
	{@render choice(
		t('look'),
		prefs.look,
		[
			['clean', t('look_clean')],
			['atlas', t('look_atlas')]
		],
		(v) => ((prefs.look = v as 'clean'), prefs.save())
	)}
	{@render choice(
		t('motion'),
		prefs.motion,
		[
			['full', t('motion_full')],
			['reduced', t('motion_reduced')],
			['still', t('motion_still')]
		],
		(v) => ((prefs.motion = v as 'full'), prefs.save())
	)}
	{@render choice(
		t('questions'),
		prefs.questions ? 'on' : 'off',
		[
			['on', t('on')],
			['off', t('off')]
		],
		(v) => ((prefs.questions = v === 'on'), prefs.save())
	)}
	<p class="hint">{t('display_note')}</p>
</Modal>
