<script lang="ts">
	import { number } from '#lib/content/numbers.ts';
	import { tip } from '#lib/client/tip.svelte.ts';
	/** Columns side by side for steps that have an order. */
	let {
		labels,
		values,
		fair,
		says = (label: string, n: number) => `${label}: ${number(n)}`
	}: {
		labels: string[];
		values: number[];
		/** Expected share of each column, drawn as a line. The exact numbers are then in the tooltips. */
		fair?: number[];
		says?: (label: string, n: number, i: number) => string;
	} = $props();
	const sum = $derived(
		Math.max(
			1,
			values.reduce((a, b) => a + b, 0)
		)
	);
	const most = $derived(Math.max(...values.map((v) => v / sum), ...(fair ?? [0]), 0.001));
</script>

<ol class="flex gap-1 sm:gap-2">
	{#each labels as label, i (label)}
		<li class="min-w-0 flex-1 text-center" {@attach tip(says(label, values[i], i), !!fair)}>
			<span class="slot" aria-hidden="true">
				<span class="column" style:height="{(values[i] / sum / most) * 100}%">
					{#if !fair}<span class="cap">{number(values[i])}</span>{/if}
				</span>
				{#if fair}<span class="fair" style:bottom="{(fair[i] / most) * 100}%"></span>{/if}
			</span>
			<span class="hint block pt-1 leading-tight break-words">{label}</span>
			<span class="sr-only">{says(label, values[i], i)}</span>
		</li>
	{/each}
</ol>

<style>
	.slot {
		position: relative;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		height: 8rem;
		margin-top: 1.4rem;
		border-bottom: 1px solid var(--line);
	}
	.column {
		position: relative;
		width: min(1.5rem, 70%);
		border-radius: 4px 4px 0 0;
		background: var(--accent);
	}
	.cap {
		position: absolute;
		bottom: 100%;
		left: 50%;
		transform: translateX(-50%);
		padding-bottom: 2px;
		font-size: 0.8rem;
		white-space: nowrap;
	}
	.fair {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 2px dashed var(--muted);
	}
</style>
