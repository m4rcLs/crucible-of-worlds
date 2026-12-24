<script lang="ts">
	import { linkTerms } from '#lib/content/glossary.ts';
	import Term from './Term.svelte';
	/** Text in which the rule terms explain themselves. */
	let { text, skip = '' }: { text: string; skip?: string } = $props();
</script>

{#each linkTerms(text, skip) as part, i (i)}{#if typeof part === 'string'}{part}{:else}<Term
			id={part.id}
			text={part.text}
		/>{/if}{/each}
