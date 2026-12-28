<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { pictured } from '#lib/client/pictures.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import type { Ref } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	/** The picture of a creation, if there is one. A click shows it large. */
	let { of, name, size, quiet = false }: { of: Ref; name: string; size: number; quiet?: boolean } = $props();
	const lobby = getLobby();
	const src = $derived(pictured(of) ? lobby.picture(of) : undefined);
	const mark = $derived(size < 64 ? 16 : 28);
</script>

{#if src}<span class="group relative z-1 shrink-0" style:width="{size}px" style:height="{size}px">
		<img
			{src}
			alt={quiet ? '' : t('picture_of', { name })}
			width={size}
			height={size}
			loading="lazy"
			decoding="async"
			class="border-line size-full rounded-lg border object-cover"
		/>
		<button
			type="button"
			class="absolute inset-0 cursor-zoom-in rounded-lg"
			aria-label={t('picture_large_of', { name })}
			title={t('picture_large')}
			onclick={() => (ui.picture = { of, name })}
		>
			<span
				class="absolute right-0.5 bottom-0.5 grid place-items-center rounded-md bg-black/65 text-white transition-colors group-hover:bg-black/90"
				style:width="{mark}px"
				style:height="{mark}px"
			>
				<Icon name="enlarge" size={mark * 0.7} />
			</span>
		</button>
	</span>{/if}
