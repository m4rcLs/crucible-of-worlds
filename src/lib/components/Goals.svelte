<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { settle, unfold } from '#lib/client/motion.ts';
	import { goalName } from '#lib/content/house.ts';
	import { matches, VALUE } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import Points from './Points.svelte';
	import Term from './Term.svelte';
	import Write from './Write.svelte';
	/** The three open objectives. "ready" shows only those the current turn fulfils, for use next to a form. */
	let { ready = false }: { ready?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const g = $derived(s.goals);
	const fits = $derived(lobby.mine && g && !g.done ? matches(s, lobby.me!) : []);
	const row = $derived(ready ? fits.map((m) => m.card) : (g?.row ?? []));
	const due = $derived(lobby.me ? (g?.due[lobby.me] ?? 0) : 0);
	let open = $state('');
	let how = $state('');
	$effect(() => {
		if (open && !fits.some((m) => m.card === open)) open = '';
	});
	async function take(card: string) {
		if ((await lobby.run({ do: 'fulfil', card, how })).ok) open = how = '';
	}
</script>

{#if g && (row.length || !ready)}
	<section class={ready ? 'border-line max-h-[45%] scroll-y border-t p-3' : 'mb-4'} aria-label={t('goals_title')}>
		{#if !ready}
			<h3 class="mb-1 flex items-center gap-2"><Icon name="goal" /><Term id="goals" text={t('goals_title')} /></h3>
			{#if due}<p class="mb-1.5 text-sm"><strong><Points n="+{due}" /></strong> {t('goal_due')}</p>
			{:else}<p class="hint mb-1.5">{t('goals_text')}</p>{/if}
		{/if}
		<ul class="space-y-1.5">
			{#each row as card (card)}
				{@const fit = fits.find((m) => m.card === card)}
				<li class="well p-2.5 {fit ? '!border-accent !bg-accent/10' : ''}" animate:settle in:unfold data-goal={card}>
					<div class="flex items-baseline gap-2">
						<strong class="flex-1 font-serif">{goalName(g.age, card)}</strong>
						<span class="font-semibold" title={t(card[0] === 'h' ? 'goal_simple' : 'goal_builds')}>
							<Points n="+{fit?.power ?? VALUE[g.age][card]}" />
						</span>
					</div>
					<p class="text-sm">{t(`goal_${g.age}_${card}_s`)}</p>
					{#if fit}
						{#if open === card}
							<form
								class="mt-2 space-y-2"
								transition:unfold
								onsubmit={(e) => {
									e.preventDefault();
									void take(card);
								}}
							>
								{#if fit.word}
									<div>
										<span class="label" aria-hidden="true">{t('goal_how')}</span>
										<Write
											bind:value={how}
											max={500}
											label={t('goal_how')}
											placeholder={t('goal_how_eg')}
											links={false}
											required
										/>
									</div>
									<p class="hint">{t('goal_judge')}</p>
								{/if}
								{#if fit.power < VALUE[g.age][card]}<p class="hint">{t('goal_less')}</p>{/if}
								<p class="hint">{t('goal_final')}</p>
								<div class="flex gap-2">
									<button class="btn main small" disabled={lobby.busy || (fit.word && !how.trim())}>
										<Icon name="check" size={16} />{t('goal_take')}
									</button>
									<button type="button" class="btn small" onclick={() => (open = '')}>{t('cancel')}</button>
								</div>
							</form>
						{:else}
							<button type="button" class="btn small mt-1.5" onclick={() => ((open = card), (how = ''))}>
								<Icon name="check" size={16} />{t(fit.word ? 'goal_take' : 'goal_ready')}
							</button>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
		{#if !ready && lobby.mine && g.done}<p class="hint mt-1.5">{t('goal_done')}</p>{/if}
	</section>
{/if}
