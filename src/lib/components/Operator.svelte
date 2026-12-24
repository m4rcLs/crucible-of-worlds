<script lang="ts">
	import { t } from '#lib/i18n.ts';

	let { operator: o }: { operator: { name: string; address: string[]; email: string } } = $props();
</script>

{#if o.name}
	<address class="not-italic">
		<strong>{o.name}</strong>
		{#each o.address as line, i (i)}<br />{line}{/each}
	</address>
	{#if o.email}<p>{t('imprint_contact')}: <a href="mailto:{o.email}">{o.email}</a></p>{/if}
{:else}
	<p class="hint">{t('imprint_missing')}</p>
{/if}
