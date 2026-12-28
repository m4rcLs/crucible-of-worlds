<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { costKeys } from '#lib/engine/settings.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import Rich from './Rich.svelte';
	import Points from './Points.svelte';
	import Reveal from './Reveal.svelte';
	/** What the new age is about, and which powers have become cheaper or dearer. */
	let { age, onclose }: { age: number; onclose: () => void } = $props();
	const lobby = getLobby();
	const costs = $derived(lobby.s.settings.costs);
	const gods = $derived(lobby.log.findLast((e) => e.type === 'gods' && e.age === age - 1));
	const list = $derived(
		age > 0
			? costKeys.map((k) => ({ k, now: costs[k][age], old: costs[k][age - 1] })).filter((x) => x.now !== x.old)
			: []
	);
</script>

<Modal patient title={t(`age_${age}`)} {onclose}>
	<p class="rise mb-4 text-lg"><Rich text={t(`age_${age}_text`)} skip="age" /></p>
	{#if gods?.data.list.length}
		<section class="mb-5">
			<h3 class="mb-1.5">{t('reveal_title')}</h3>
			<Reveal of={gods} />
		</section>
	{/if}
	{#if list.length}
		<div class="grid gap-4 sm:grid-cols-2">
			{#each [['cheaper', list.filter((x) => x.now < x.old)], ['dearer', list.filter((x) => x.now > x.old)]] as const as [k, rows] (k)}
				{#if rows.length}
					<section>
						<h3 class="mb-1 flex items-center gap-1.5 {k === 'cheaper' ? 'text-good' : 'text-bad'}">
							<Icon name={k === 'cheaper' ? 'down' : 'up'} />{t(k)}
						</h3>
						<ul>
							{#each rows as x, i (x.k)}<li class="rise flex justify-between gap-3" style:--i={i * 0.6 + 2}>
									<span>{t(`power_${x.k}`)}</span><span class="tabular-nums">
										<span class="text-muted">{x.old} →</span> <strong><Points n={x.now} column /></strong>
									</span>
								</li>{/each}
						</ul>
					</section>
				{/if}
			{/each}
		</div>
	{/if}
</Modal>
