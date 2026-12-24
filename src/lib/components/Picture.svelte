<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { pictured } from '#lib/client/pictures.svelte.ts';
	import type { Ref } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	/** The picture of a creation, if there is one. */
	let { of, name, size, quiet = false }: { of: Ref; name: string; size: number; quiet?: boolean } = $props();
	const lobby = getLobby();
	const src = $derived(pictured(of) ? lobby.picture(of) : undefined);
</script>

{#if src}<img
		{src}
		alt={quiet ? '' : t('picture_of', { name })}
		width={size}
		height={size}
		loading="lazy"
		class="border-line shrink-0 rounded-lg border object-cover"
		style:width="{size}px"
		style:height="{size}px"
	/>{/if}
