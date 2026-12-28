<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { godName } from '#lib/content/house.ts';
	import { choosing, reward, share } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Count from './Count.svelte';
	import GodCard from './GodCard.svelte';
	import Icon from './Icon.svelte';
	import Points from './Points.svelte';
	import Say from './Say.svelte';
	import Term from './Term.svelte';
	import Write from './Write.svelte';
	import { points } from '#lib/client/points.ts';
	/** The own secret god, the open count for all ten, and the prophecies of the last age. */
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const g = $derived(s.gods);
	const own = $derived(lobby.own);
	const god = $derived(own && own.kept !== null ? (own.gods[own.kept] ?? null) : null);
	const marks = $derived(god === null || !g ? 0 : g.marks[god]);
	const prophecies = $derived(Object.values(s.prophecies).toReversed());
	const mine = $derived(prophecies.some((p) => p.by === lobby.me && !p.done));
	let text = $state('');
	async function speak(e: SubmitEvent) {
		e.preventDefault();
		if ((await lobby.run({ do: 'prophecy', text })).ok) text = '';
	}
	const SCALE = [0, 1, 3, 6, 9, 13];
</script>

{#if g}
	<div class="space-y-5 p-3">
		{#if lobby.me}
			<section aria-label={t('god_yours')}>
				<h3 class="mb-1.5">{t('god_yours')}</h3>
				{#if god !== null}
					<div class="card p-3.5">
						<GodCard age={g.age} {god} />
						<p class="border-line mt-3 border-t pt-2">
							<strong>{t('marks_n', { n: marks })}</strong> · {#if g.age === 2}{t('god_words', {
									n: share(marks, g.n)
								})}{:else}<Say text={t('god_worth', { n: points(reward(marks, g.n)) })} />{/if}
						</p>
					</div>
					<p class="hint mt-1.5">{t('god_secret')}</p>
				{:else if own?.gods.length === 2 && choosing(s, lobby.me)}
					<button type="button" class="btn main w-full" onclick={() => (ui.god = true)}>
						<Icon name="god" />{t('god_choose_open')}
					</button>
				{:else}<p class="hint">{t('god_none')}</p>{/if}
			</section>
		{/if}
		{#if g.age === 2}
			<section>
				<h3 class="mb-1"><Term id="prophecy" text={t('prophecies')} /></h3>
				{#if lobby.mine && !mine}
					<form class="mb-2 space-y-1.5" onsubmit={speak}>
						<Write
							bind:value={text}
							max={300}
							label={t('prophecy_speak')}
							placeholder={t('prophecy_eg')}
							links={false}
						/>
						<button class="btn small" disabled={!text.trim() || lobby.busy}>{t('prophecy_speak')}</button>
					</form>
				{:else}<p class="hint mb-1.5">{t('prophecy_text')}</p>{/if}
				<ul class="space-y-1.5">
					{#each prophecies as p (p.id)}
						<li class="well p-2.5 {p.done ? 'opacity-70' : ''}">
							<p class="font-serif italic">{p.text}</p>
							<div class="mt-1 flex items-center gap-2">
								<span class="hint flex-1">{s.seats[p.by]?.name}{p.done ? ` · ${t('prophecy_done')}` : ''}</span>
								{#if lobby.me && !p.done}<button
										type="button"
										class="btn small"
										onclick={() => confirm(t('prophecy_ask')) && lobby.run({ do: 'prophecyTrue', id: p.id })}
									>
										{t('prophecy_true')}
									</button>{/if}
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		<section>
			<h3 class="mb-1"><Term id="gods" text={t('god_tally')} /></h3>
			<p class="hint mb-2">{t('god_tally_text', { n: g.n <= 3 ? 2 : 1 })}</p>
			<ol>
				{#each g.marks as n, i (i)}
					<li class="border-line flex gap-2 border-t py-1.5" data-god={i}>
						<div class="min-w-0 flex-1">
							<strong class={i === god ? 'text-accent' : ''}>{godName(g.age, i)}</strong>
							{#if g.turn[i]}<span class="chip !py-0 text-sm">{t('god_fed_now')}</span>{/if}
							<p class="hint leading-snug">{t(`god_${g.age}_${i}_f`)}</p>
						</div>
						<strong class="text-xl tabular-nums"><Count value={n} /></strong>
					</li>
				{/each}
			</ol>
		</section>
		<section>
			<h3 class="mb-1">{t('god_scale')}</h3>
			{#if g.n > 5}<p class="hint mb-1">{t('god_scale_half')}</p>{/if}
			<table class="w-full text-center text-sm tabular-nums">
				<tbody>
					<tr>
						{#each SCALE as from, i (from)}<td class="border-line border px-1 py-1">
								{i === SCALE.length - 1 ? `${from}+` : SCALE[i + 1] - from > 1 ? `${from}–${SCALE[i + 1] - 1}` : from}
							</td>{/each}
					</tr>
					<tr class="font-semibold">
						{#each SCALE as from (from)}<td class="border-line border px-1 py-1">
								{#if g.age === 2}{share(from, 4)}{:else}<Points n={reward(from, 4)} />{/if}
							</td>{/each}
					</tr>
				</tbody>
			</table>
			<p class="hint mt-1">{t(g.age === 2 ? 'epilogue_text' : 'god_scale_more')}</p>
		</section>
	</div>
{/if}
