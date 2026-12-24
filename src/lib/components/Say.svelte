<script lang="ts">
	import { split } from '#lib/client/points.ts';
	import Points from './Points.svelte';
	/** Text in which amounts of power, marked with "points()", carry their icon. */
	let { text }: { text: string } = $props();
</script>

{#each split(text) as part, i (i)}{#if typeof part === 'string'}{part}{:else}<Points n={part.n} />{/if}{/each}
