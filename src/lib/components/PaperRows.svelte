<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n.ts';
	import Dice from './Dice.svelte';
	import Icon from './Icon.svelte';
	/** A table for two dice. The app rolls, or somebody taps the line that the real dice have shown. */
	let {
		rows,
		picked = null,
		dice = null,
		onpick
	}: {
		rows: string[];
		picked?: number | null;
		dice?: number[] | null;
		onpick: (sum: number, dice: number[] | null) => void;
	} = $props();
	const die = () => 1 + Math.floor(Math.random() * 6);
	function roll() {
		const two = [die(), die()];
		onpick(two[0] + two[1], two);
	}
	let list: HTMLElement;
	onMount(() => list.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }));
</script>

<div class="mb-3 flex flex-wrap items-center gap-3">
	<button type="button" class="btn main" onclick={roll}><Icon name="dice" />{t('paper_app_rolls')}</button>
	{#if dice}{#key dice}<Dice values={dice} size={34} />{/key}{:else}<span class="hint">{t('paper_tap_line')}</span>{/if}
</div>
<ol bind:this={list} class="grid gap-1 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-6">
	{#each rows as x, i (i)}<li>
			<button
				type="button"
				class="btn w-full !justify-start text-left"
				aria-pressed={picked === i}
				onclick={() => onpick(i + 2, null)}
			>
				<strong class="w-6 text-right tabular-nums">{i + 2}</strong><span>{x}</span>
			</button>
		</li>{/each}
</ol>
