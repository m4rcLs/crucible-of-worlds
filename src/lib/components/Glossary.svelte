<script lang="ts">
	import { groups, terms } from '#lib/content/glossary.ts';
	import { COSTS, type Settings } from '#lib/engine/settings.ts';
	import { t } from '#lib/i18n.ts';
	import Rich from './Rich.svelte';
	import Points from './Points.svelte';

	/** All terms with search. Prices are those of the world that is open, not just the rulebook's. */
	let { focus = '', costs = COSTS as unknown as Settings['costs'] }: { focus?: string; costs?: Settings['costs'] } =
		$props();
	let q = $state('');
	const hit = (id: string) => {
		const x = q.trim().toLowerCase();
		return !x || ['t', 's', 'l'].some((k) => t(`g_${id}_${k}`).toLowerCase().includes(x));
	};
	const found = $derived(terms.filter((x) => hit(x.id)));
	const show = (node: HTMLElement) => {
		if (focus && node.dataset.id === focus) requestAnimationFrame(() => node.scrollIntoView({ block: 'start' }));
	};
</script>

<input
	class="field mb-4"
	type="search"
	bind:value={q}
	placeholder={t('glossary_search')}
	aria-label={t('glossary_search')}
/>
{#if !found.length}<p class="hint">{t('glossary_none')}</p>{/if}
{#each groups as g (g)}
	{@const list = found.filter((x) => x.group === g)}
	{#if list.length}
		<h2 class="mt-6 mb-2 first:mt-0">{t(`glossary_${g}`)}</h2>
		{#each list as x (x.id)}
			<article
				data-id={x.id}
				class="border-line scroll-mt-4 border-t py-3"
				class:font-medium={focus === x.id}
				{@attach show}
			>
				<h3>
					{#if x.id === 'power'}<Points n={t('g_power_t')} />{:else}{t(`g_${x.id}_t`)}{/if}
				</h3>
				<p class="mt-1 whitespace-pre-line"><Rich text={t(`g_${x.id}_l`)} skip={x.id} /></p>
				{#if x.costs}
					<table class="mt-2 text-sm">
						<thead>
							<tr class="text-muted text-left">
								<th class="pr-4 font-normal"><Points n={t('cost')} /></th>{#each [0, 1, 2] as a (a)}<th
										class="pr-4 font-normal"
									>
										{t(`age_${a}`)}
									</th>{/each}
							</tr>
						</thead>
						<tbody>
							{#each x.costs as c (c)}
								<tr>
									<td class="pr-4">{t(`power_${c}`)}</td>
									{#each costs[c] as v, i (i)}<td class="pr-4 tabular-nums">{v}</td>{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				{/if}
			</article>
		{/each}
	{/if}
{/each}
