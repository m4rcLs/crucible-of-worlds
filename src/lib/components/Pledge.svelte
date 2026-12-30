<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { players } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Term from './Term.svelte';
	import Icon from './Icon.svelte';
	import Say from './Say.svelte';
	import { points } from '#lib/client/points.ts';
	/** Promise power to somebody else for a new race. */
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const others = $derived(players(s).filter((p) => p.id !== lobby.me && !p.npc));
	const mine = $derived(lobby.seat?.pledge);
	let to = $state('');
	let amount = $state(3);
</script>

{#if others.length && lobby.seat?.inGame}
	<details class="border-line border-t py-2" open={!!mine}>
		<summary>{t('pledge')}</summary>
		<div class="mt-2 space-y-2">
			<p class="hint"><Term id="pledge" />: {t('pledge_note')}</p>
			{#if mine}
				<p><Say text={t('pledge_now', { n: points(mine.amount), name: s.seats[mine.to]?.name ?? '' })} /></p>
				<button type="button" class="btn small" onclick={() => lobby.run({ do: 'pledge', amount: 0 })}>
					{t('pledge_stop')}
				</button>
			{:else}
				<div class="flex gap-2">
					<select class="field" bind:value={to} aria-label={t('pledge_to')}>
						<option value="">{t('pledge_to')}</option>{#each others as p (p.id)}<option value={p.id}>
								{p.name}
							</option>{/each}
					</select>
					<span class="text-accent self-center"><Icon name="power" /></span>
					<input
						class="field !w-20"
						type="number"
						min="1"
						max={lobby.seat.power}
						bind:value={amount}
						aria-label={t('points')}
					/>
				</div>
				<button
					type="button"
					class="btn small"
					disabled={!to || !amount}
					onclick={() => lobby.run({ do: 'pledge', to, amount })}
				>
					{t('pledge_do')}
				</button>
			{/if}
		</div>
	</details>
{/if}
