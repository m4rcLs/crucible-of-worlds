<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n.ts';
	import Footer from './Footer.svelte';
	import Icon from './Icon.svelte';

	let {
		title,
		wide = false,
		/** Asks search engines not to list the page, for pages with personal details. */
		unlisted = false,
		children
	}: { title: string; wide?: boolean; unlisted?: boolean; children: Snippet } = $props();
</script>

<svelte:head>
	<title>{title} · {t('app_name')}</title>
	{#if unlisted}<meta name="robots" content="noindex" />{/if}
</svelte:head>
<main class={['prose-page appear', { wide }]}>
	<p class="!mt-0 print:hidden"><a class="btn small" href="/"><Icon name="left" size={16} />{t('app_name')}</a></p>
	<h1 class="mt-6 mb-4">{title}</h1>
	{@render children()}
</main>
<Footer />
