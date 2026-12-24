<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	/** An amount of power, always with its icon. "column" lines up the numbers of a list. */
	let { n = '', column = false, children }: { n?: number | string; column?: boolean; children?: Snippet } = $props();
</script>

<span class="points">
	<Icon name="power" /><span class={column ? 'inline-block min-w-[2ch] text-right' : ''}>
		{#if children}{@render children()}{:else}{n}{/if}
	</span>
</span>
