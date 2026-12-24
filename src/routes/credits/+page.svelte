<script lang="ts">
	import Page from '#lib/components/Page.svelte';
	import { fonts, software, works } from '#lib/content/pages.ts';
	import { t } from '#lib/i18n.ts';

	let { data } = $props();
</script>

<Page title={t('credits')}>
	<p>{t('credits_text')}</p>
	<h2>{t('credits_works')}</h2>
	<dl class="space-y-3">
		{#each works as w (w.name)}
			<div>
				<dt><cite class="font-semibold">{w.name}</cite>, {w.by}, {w.year}</dt>
				<dd class="hint">{t(`credits_${w.about}`)}</dd>
			</div>
		{/each}
	</dl>
	<p>{t('credits_free')}</p>
	<h2>{t('credits_source')}</h2>
	<p>{t('credits_source_text')}</p>
	<p>
		{#if data.operator.source}<a href={data.operator.source}>{data.operator.source}</a>{:else}<span class="hint">
				{t('credits_source_none')}
			</span>{/if}
	</p>
	<h2>{t('credits_software')}</h2>
	<ul>
		{#each software as [name, license] (name)}<li>{name} <span class="hint">({license})</span></li>{/each}
	</ul>
	<h2>{t('credits_fonts')}</h2>
	<p>{t('credits_fonts_text')}</p>
	<ul>
		{#each fonts as [name, file] (name)}<li>
				{name} <span class="hint">(<a href="/licenses/{file}.txt">SIL Open Font License 1.1</a>)</span>
			</li>{/each}
	</ul>
</Page>
