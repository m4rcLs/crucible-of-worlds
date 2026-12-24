<script lang="ts">
	import { number, percent } from '#lib/content/numbers.ts';
	import { tip } from '#lib/client/tip.svelte.ts';
	import { t } from '#lib/i18n.ts';
	/** How much is lawful, neutral and chaotic, as one divided bar per row. */
	let { rows }: { rows: { label: string; n: Partial<Record<string, number>> }[] } = $props();
	const sides = ['lawful', 'neutral', 'chaotic'] as const;
	const color = { lawful: 'lawful', neutral: 'even', chaotic: 'chaotic' };
	const list = $derived(
		rows.map((r) => ({ ...r, sum: sides.reduce((a, k) => a + (r.n[k] ?? 0), 0) })).filter((r) => r.sum)
	);
</script>

<ul class="mb-3 flex flex-wrap gap-x-5 gap-y-1">
	{#each sides as k (k)}<li class="flex items-center gap-2">
			<span class="size-3 rounded-sm" style:background="var(--{color[k]})"></span>{t(k)}
		</li>{/each}
</ul>
<ul class="space-y-3">
	{#each list as r (r.label)}
		<li>
			<span>{r.label}</span>
			<div class="flex gap-0.5">
				{#each sides.filter((k) => r.n[k]) as k (k)}
					{@const part = r.n[k]! / r.sum}
					<span
						class="part"
						style:flex="{part} 1 0"
						style:background="var(--{color[k]})"
						style:color="var(--on-{color[k]})"
						{@attach tip(`${t(k)}: ${number(r.n[k]!)} (${percent(part)})`)}
					>
						<span class="sr-only">{t(k)} {percent(part)}</span>
						{#if part >= 0.14}<span aria-hidden="true">{percent(part)}</span>{/if}
					</span>
				{/each}
			</div>
		</li>
	{/each}
</ul>

<style>
	.part {
		display: block;
		height: 1.75rem;
		min-width: 3px;
		padding-inline: 0.45rem;
		border-radius: 4px;
		font-size: 0.9rem;
		line-height: 1.75rem;
		white-space: nowrap;
	}
	.part:not(:has([aria-hidden])) {
		padding: 0;
	}
</style>
