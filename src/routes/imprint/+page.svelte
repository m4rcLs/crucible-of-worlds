<script lang="ts">
	import Operator from '#lib/components/Operator.svelte';
	import Page from '#lib/components/Page.svelte';
	import { t } from '#lib/i18n.ts';

	let { data } = $props();
</script>

<Page title={t('imprint')} unlisted>
	<p class="hint">{t('imprint_law')}</p>
	<Operator operator={data.operator} />
	{#if data.operator.name}
		<h2>{t('imprint_content')}</h2>
		<p>{data.operator.name}</p>
	{/if}
	<p>{t('imprint_report')}</p>
</Page>
