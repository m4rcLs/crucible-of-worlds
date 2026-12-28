<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { asked, type Story } from '#lib/content/lore.ts';
	import Linked from './Linked.svelte';
	/** What somebody told, together with the question it answers. */
	let { of, by = false }: { of: Story; by?: boolean } = $props();
	const lobby = getLobby();
</script>

<blockquote class="border-accent/50 mt-1 border-l-2 pl-2.5 font-serif">
	{#if asked(of)}<p class="hint font-semibold">{asked(of)}</p>{/if}
	<p class="break-words whitespace-pre-line italic">
		<Linked text={of.text} />{#if by}<span class="hint not-italic">
				&nbsp;– {lobby.s.seats[of.seat ?? '']?.name}
			</span>{/if}
	</p>
</blockquote>
