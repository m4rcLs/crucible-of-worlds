<script lang="ts">
	import { onMount } from 'svelte';
	import { api, getLobby } from '#lib/client/lobby.svelte.ts';
	import { locale, t } from '#lib/i18n.ts';
	import type { OldLine } from '#lib/shared.ts';
	import Fates from './Fates.svelte';
	import Icon from './Icon.svelte';
	import Say from './Say.svelte';

	/** The world of a thousand years ago: what has become of it, and its chronicle. */
	let { onplace }: { onplace: (hex: number) => void } = $props();
	const lobby = getLobby();
	const old = $derived(lobby.s.before!);
	let lines = $state.raw<OldLine[] | null>(null);
	let older = $state<string | null>(null);
	let failed = $state(false);
	let q = $state('');
	let count = $state(80);
	onMount(async () => {
		try {
			({ lines, older } = await api(`/api/l/${lobby.id}/past`));
		} catch {
			failed = true;
		}
	});
	const lang = locale();
	const list = $derived.by(() => {
		const x = q.trim().toLowerCase();
		return (lines ?? []).filter((e) => !x || [e[lang], ...(e.told ?? [])].join(' ').toLowerCase().includes(x));
	});
	const shown = $derived(list.slice(0, count));
</script>

<div class="p-4">
	<h2 class="text-3xl">{old.name}</h2>
	<p class="mt-1">{t('old_intro')}</p>
	{#if older}<a class="btn small mt-3" href="/l/{older}/world" data-sveltekit-reload>
			<Icon name="book" size={16} />{t('old_open')}
		</a>{/if}
	<Fates {onplace} />
	<h2 class="mt-8 mb-2">{t('old_chronicle')}</h2>
	{#if failed}<p class="hint">{t('offline')}</p>
	{:else if !lines}<p class="hint">{t('loading')}</p>
	{:else if !lines.length}<p class="hint">{t('old_silent')}</p>
	{:else}
		<p class="hint mb-2">{t('old_gods')}</p>
		<input class="field mb-2" type="search" bind:value={q} placeholder={t('search')} aria-label={t('search')} />
		{#if !list.length}<p class="hint">{t('chronicle_empty')}</p>{/if}
		<ol>
			{#each shown as e, i (i)}
				{#if !i || shown[i - 1].r !== e.r || shown[i - 1].a !== e.a}
					<li class="paper sticky top-0 z-[1] py-1.5 font-serif font-semibold">
						{t(`age_${e.a}`)} · {t('round_n', { n: e.r })} · {t('year_n', { n: e.y.toLocaleString(lang) })}
					</li>
				{/if}
				<li class="border-line border-t py-1.5">
					<p class="break-words"><Say text={e[lang]} /></p>
					{#each e.told ?? [] as x, n (n)}
						<blockquote
							class="border-accent/50 mt-1 border-l-2 pl-2.5 font-serif break-words whitespace-pre-line italic"
						>
							{x}
						</blockquote>
					{/each}
				</li>
			{/each}
		</ol>
		{#if list.length > count}<button type="button" class="btn mt-3 w-full" onclick={() => (count += 150)}>
				{t('show_more')}
			</button>{/if}
	{/if}
</div>
