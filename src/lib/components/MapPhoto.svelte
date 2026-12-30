<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { glide } from '#lib/client/motion.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import PictureTools from './PictureTools.svelte';
	/** Photos of the drawn map, one for each age. */
	let { small = false }: { small?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const lastWith = () => [2, 1, 0].find((a) => lobby.picture({ t: 'map', id: String(a) })) ?? s.age;
	/** Follows the game until somebody looks at another age. */
	let chosen = $state<number | null>(null);
	const age = $derived(chosen ?? (small ? s.age : lastWith()));
	const of = $derived({ t: 'map' as const, id: String(age) });
	const name = $derived(`${t('paper_map')} · ${t(`age_${age}`)}`);
	const src = $derived(lobby.picture(of));
</script>

{#if src || lobby.pictures.on || s.age}
	<section class={small ? '' : 'flex h-full flex-col p-3'} aria-label={t('paper_map')}>
		<div class="mb-2 flex flex-wrap items-center gap-2">
			<svelte:element this={small ? 'h3' : 'h2'} class="flex-1">{t('paper_map')}</svelte:element>
			{#if s.age}<div class="glide flex gap-1" {@attach glide}>
					{#each { length: s.age + 1 }, a (a)}<button
							type="button"
							class="btn small ghost !bg-transparent !border-transparent !shadow-none"
							aria-pressed={age === a}
							onclick={() => (chosen = a)}
						>
							{t('age_short', { n: a + 1 })}
						</button>{/each}
				</div>{/if}
		</div>
		{#if src}<button
				type="button"
				class="block {small ? '' : 'min-h-0 flex-1'}"
				aria-label="{t('picture_large')}: {name}"
				onclick={() => (ui.picture = { of, name })}
			>
				<img
					{src}
					alt={name}
					class="border-line mx-auto max-w-full rounded-lg border object-contain {small ? 'max-h-72' : 'max-h-full'}"
				/>
			</button>
		{:else}<p class="hint">{t('paper_map_none')}</p>{/if}
		{#key age}<div class="mt-2 flex flex-wrap gap-2"><PictureTools {of} {name} mine={!!lobby.me} whole /></div>{/key}
	</section>
{/if}
