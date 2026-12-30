<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { settle, unfold } from '#lib/client/motion.ts';
	import { goalName } from '#lib/content/house.ts';
	import { activeSeat, VALUE } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import Points from './Points.svelte';
	/** The open objectives of the table. The group decides when one is fulfilled. */
	let { edit = false }: { edit?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const g = $derived(s.phase === 'playing' ? s.goals : null);
	const due = $derived(Object.entries(g?.due ?? {}).filter(([id, n]) => n && s.seats[id]));
	let open = $state('');
	let who = $state('');
	async function take(card: string) {
		if ((await lobby.run({ do: 'objective', card, seat: who })).ok) open = '';
	}
</script>

{#if g}
	<section aria-label={t('goals_title')}>
		<h3 class="mb-2 flex items-center gap-2 text-xl"><Icon name="goal" />{t('goals_title')}</h3>
		{#if due.length}<p class="mb-2">
				{t('goal_due')}: {#each due as [id, n], i (id)}{i ? ', ' : ''}{s.seats[id].name}
					<strong><Points n="+{n}" /></strong>{/each}
			</p>{/if}
		<ul class="grid grid-cols-1 gap-2 sm:grid-cols-3">
			{#each g.row as card (card)}
				<li class="well flex flex-col p-3" animate:settle in:unfold data-goal={card}>
					<div class="flex items-baseline gap-2">
						<strong class="flex-1 font-serif text-xl leading-tight">{goalName(g.age, card)}</strong>
						<strong class="text-xl"><Points n="+{VALUE[g.age][card]}" /></strong>
					</div>
					<p class="mt-1 flex-1">{t(`goal_${g.age}_${card}_s`)}</p>
					{#if edit && open === card}
						<div class="mt-2 space-y-2" transition:unfold>
							<select class="field" bind:value={who} aria-label={t('player')}>
								{#each lobby.members as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
							</select>
							<div class="flex flex-wrap gap-2">
								<button type="button" class="btn main small" disabled={lobby.busy} onclick={() => take(card)}>
									<Icon name="check" size={16} />{t('goal_take')}
								</button>
								<button type="button" class="btn small" onclick={() => (open = '')}>{t('cancel')}</button>
							</div>
						</div>
					{:else if edit}
						<div class="mt-2 flex flex-wrap gap-2">
							<button
								type="button"
								class="btn small"
								aria-label="{t('goal_take')}: {goalName(g.age, card)}"
								onclick={() => ((who = activeSeat(s) ?? lobby.members[0].id), (open = card))}
							>
								<Icon name="check" size={16} />{t('goal_take')}
							</button>
							<button
								type="button"
								class="btn small icon"
								aria-label="{t('paper_swap')}: {goalName(g.age, card)}"
								title={t('paper_swap')}
								disabled={lobby.busy}
								onclick={() => lobby.run({ do: 'swap', card })}
							>
								<Icon name="refresh" size={16} />
							</button>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
