<script lang="ts" module>
	export interface Row {
		label: string;
		n: number;
		/** Small picture in front of the label. */
		pic?: string;
	}
</script>

<script lang="ts">
	import { number, percent } from '#lib/content/numbers.ts';
	import { tip } from '#lib/client/tip.svelte.ts';
	import { t } from '#lib/i18n.ts';
	/** Rows with a bar each. Shows shares of `of`, or the plain numbers without it. */
	let {
		rows,
		of = 0,
		top = 0,
		full = false,
		wide = false
	}: { rows: Row[]; of?: number; top?: number; full?: boolean; wide?: boolean } = $props();
	let all = $state(false);
	const most = $derived(full ? of : Math.max(1, ...rows.map((r) => r.n)));
	const list = $derived(all || !top ? rows : rows.slice(0, top));
	const value = (r: Row) => (of ? percent(r.n / of) : number(r.n));
</script>

<ul class={wide ? 'grid gap-x-8 gap-y-2.5 sm:grid-cols-2' : 'space-y-2.5'}>
	{#each list as r (r.label)}
		<li class="flex items-center gap-2.5" {@attach tip(of ? `${r.label}: ${number(r.n)} (${value(r)})` : null)}>
			{#if r.pic !== undefined}<span class="size-9 shrink-0">
					{#if r.pic}<img src={r.pic} alt="" class="size-9" />{/if}
				</span>{/if}
			<div class="min-w-0 flex-1">
				<div class="flex justify-between gap-3">
					<span class="min-w-0 break-words">{r.label}</span><span class="tabular-nums">{value(r)}</span>
				</div>
				<span class="bar" class:none={!r.n} style:width="{(r.n / most) * 100}%"></span>
			</div>
		</li>
	{/each}
</ul>
{#if top && rows.length > top && !all}
	<button type="button" class="btn small mt-3" onclick={() => (all = true)}>
		{t('numbers_all', { n: rows.length })}
	</button>
{/if}

<style>
	.bar {
		display: block;
		height: 0.5rem;
		min-width: 2px;
		margin-top: 0.15rem;
		border-radius: 0 4px 4px 0;
		background: var(--accent);
	}
	.none {
		visibility: hidden;
	}
</style>
