<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n.ts';
	import Footer from './Footer.svelte';
	import Icon from './Icon.svelte';

	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<svelte:head><title>{title} · {t('app_name')}</title></svelte:head>
<main class="prose-page appear">
	<p class="!mt-0"><a class="btn small" href="/"><Icon name="left" size={16} />{t('app_name')}</a></p>
	<h1 class="mt-6 mb-4">{title}</h1>
	{@render children()}
</main>
<Footer />
