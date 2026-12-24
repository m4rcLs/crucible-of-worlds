<script lang="ts">
	import { tellHero, tellUnit } from '#lib/content/war.ts';
	import type { Field, Report } from '#lib/engine/field.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';

	/** What happened in the last round, or in all rounds that were played at once. */
	let { f, rounds, from, names }: { f: Field; rounds: Report[]; from: number; names: Record<string, string> } =
		$props();
	const last = $derived(rounds.length - 1);
</script>

{#snippet round(r: Report)}
	{#each r.heroes as h, i (i)}<p class="flex items-start gap-2 py-1">
			<Icon name="avatar" size={18} />{tellHero(f, h, names)}
		</p>{/each}
	<div class="grid gap-x-6 sm:grid-cols-2">
		{#each ['a', 'd'] as const as side (side)}
			<div>
				<h4 class="hint font-semibold">{t(side === 'a' ? 'attacker' : 'defender')}</h4>
				<ul>
					{#each r.lines.filter((l) => l.side === side) as l, i (l.u)}
						{@const x = tellUnit(f, l, names)}
						<li class="rise border-line flex gap-3 border-b py-1.5 last:border-0" style:--i={i}>
							<div class="min-w-0 flex-1">
								<strong>{x.who}</strong> <span class="hint">({l.n})</span>
								<p>{x.text}</p>
								{#if x.dice}<p class="hint">{x.dice}</p>{/if}
							</div>
							<strong class="tabular-nums" class:text-bad={x.lost > 0} class:opacity-60={!x.lost}>
								{x.lost ? `−${x.lost}` : '0'}<span class="sr-only">{t('rep_lost')}</span>
							</strong>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
{/snippet}

<section class="well mb-4 p-3" aria-label={t('field_report')}>
	{#each rounds as r, i (i)}
		{#if i < last}
			<details class="border-line border-b py-1">
				<summary>{t('field_round', { round: from + i })}</summary>{@render round(r)}
			</details>
		{:else}
			<h3 class="mb-1">{t('field_round', { round: from + i })}</h3>
			{@render round(r)}
		{/if}
	{/each}
</section>
