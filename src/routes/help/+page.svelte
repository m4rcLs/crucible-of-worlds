<script lang="ts">
	import Glossary from '#lib/components/Glossary.svelte';
	import Page from '#lib/components/Page.svelte';
	import { t } from '#lib/i18n.ts';
</script>

<Page title={t('help')}>
	<h2>{t('help_start')}</h2>
	<ol class="my-2 list-decimal space-y-1 pl-6">
		{#each [1, 2, 3, 4, 5] as n (n)}<li>{t(`help_step_${n}`)}</li>{/each}
	</ol>
	<p><a href="/table">{t('help_table')}</a></p>
	<h2>{t('glossary')}</h2>
	<p>{t('help_text')} {t('help_prices')}</p>
	<div class="mt-4"><Glossary /></div>
</Page>
