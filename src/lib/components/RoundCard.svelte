<script lang="ts">
	import { onMount } from 'svelte';
	import { rise } from '#lib/client/motion.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Dice from './Dice.svelte';
	import Icon from './Icon.svelte';
	import Points from './Points.svelte';
	/** The dice of the round: power for everyone, and the roll for the order of turns. */
	let { onclose }: { onclose: () => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	let paused = $state(false);
	onMount(() => {
		const timer = setInterval(() => !paused && onclose(), 14_000);
		return () => clearInterval(timer);
	});
</script>

<section
	class="card high absolute top-3 left-1/2 z-20 max-h-[80%] w-[min(27rem,calc(100%-1.5rem))] -translate-x-1/2 scroll-y p-4"
	aria-label={t('dice')}
	transition:rise={{ y: -18, duration: 340 }}
	onpointerenter={() => (paused = true)}
	onpointerleave={() => (paused = false)}
>
	<header class="mb-2 flex items-center">
		<h2 class="flex-1">{t('round_n', { n: s.round })}</h2>
		<button type="button" class="btn icon small ghost" aria-label={t('close')} onclick={onclose}>
			<Icon name="close" size={16} />
		</button>
	</header>
	<table class="w-full text-sm">
		<thead>
			<tr class="text-muted text-left">
				<th class="font-normal">{t(lobby.together ? 'players' : 'order_of_turns')}</th><th class="font-normal">
					<Points n={t('power_gain')} />
				</th><th class="font-normal">
					{#if !lobby.together}{t('initiative')}{/if}
				</th>
			</tr>
		</thead>
		<tbody>
			{#each s.order as id, i (id)}
				{@const r = s.rolls[id]}
				<tr class="rise border-line border-t" style:--i={i + 1}>
					<td class="py-1.5 pr-2">
						<span class="flex items-center gap-2">
							{#if !lobby.together}<span class="w-4 tabular-nums">{i + 1}.</span>{/if}<Badge
								seat={s.seats[id]}
								size={20}
							/><span class="truncate">
								{s.seats[id]?.name}
							</span>
						</span>
					</td>
					<td class="py-1.5">
						{#if r}<span class="flex items-center gap-1.5">
								<Dice values={r.dice} delay={i * 140} /><span class="after-dice" style:--i={i}>
									{#if r.bonus}+{r.bonus}{/if}
									{#if r.goal}<span title={t('dice_goal')}>+{r.goal}<Icon name="goal" size={14} /></span>{/if}
									<strong>= {r.dice[0] + r.dice[1] + r.bonus + (r.goal ?? 0)}</strong>
								</span>
							</span>{/if}
					</td>
					<td class="py-1.5">
						{#if r}<span class="flex flex-wrap items-center gap-1.5">
								{#each r.start as d, n (n)}<Dice values={d} quiet />{/each}
							</span>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</section>
