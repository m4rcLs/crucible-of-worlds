<script lang="ts">
	import Operator from '#lib/components/Operator.svelte';
	import Page from '#lib/components/Page.svelte';
	import { privacy } from '#lib/content/pages.ts';
	import { locale, t } from '#lib/i18n.ts';

	let { data } = $props();
</script>

<Page title={t('privacy')} unlisted>
	{#each privacy[locale()] as s (s.title)}
		<h2>{s.title}</h2>
		{#if s.hosting && data.operator.hosting}<p>{t('privacy_hosting', { name: data.operator.hosting })}</p>{/if}
		{#each s.text as x, i (i)}
			{#if typeof x === 'string'}<p>{x}</p>{:else}<ul>
					{#each x as y (y)}<li>{y}</li>{/each}
				</ul>{/if}
		{/each}
	{/each}
	<h2>{t('privacy_who')}</h2>
	<Operator operator={data.operator} />
</Page>
