<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { getMapView } from '#lib/client/map.ts';
	import { parts } from '#lib/content/mentions.ts';
	import { t } from '#lib/i18n.ts';
	/** Text of a player. Things of the world mentioned in it lead to their page, places to the map. */
	let { text }: { text: string } = $props();
	const lobby = getLobby();
	const view = getMapView();
</script>

{#each parts(text, lobby.s) as x, i (i)}{#if typeof x === 'string'}{x}{:else if x.hex === undefined}<a
			class="decoration-accent underline underline-offset-2"
			href="/l/{lobby.id}/world#{x.t}:{x.id}"
		>
			{x.name}
		</a>{:else}<button
			type="button"
			class="decoration-accent underline underline-offset-2"
			title={t('show_place')}
			onclick={() => view()?.centre(x.hex!, true)}
		>
			{x.name}
		</button>{/if}{/each}
