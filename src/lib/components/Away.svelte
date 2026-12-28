<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { entry } from '#lib/client/points.ts';
	import { sentence } from '#lib/content/chronicle.ts';
	import { recap } from '#lib/content/recap.ts';
	import { activeSeat } from '#lib/engine/index.ts';
	import { locale, t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import Say from './Say.svelte';
	/** The most important news for someone who comes back to a world. */
	let { onplace, onmore }: { onplace: (hex: number) => void; onmore: () => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const { away, news } = untrack(() => ({
		away: lobby.away!,
		news: lobby.me ? recap(lobby.s, lobby.log, lobby.me, lobby.away!.seq) : null
	}));
	let open = $state(true);
	const close = () => (lobby.away = null);
	onMount(() => void (news?.lines.length || close()));
	const ago = () => {
		const f = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
		const hours = (away.at - Date.now()) / 3_600_000;
		if (hours > -1) return f.format(Math.round(hours * 60), 'minute');
		return hours > -36 ? f.format(Math.round(hours), 'hour') : f.format(Math.round(hours / 24), 'day');
	};
</script>

{#if news?.lines.length}
	<Modal patient bind:open title={t('away_title')} onclose={close}>
		<p class="hint mb-3">
			{t('away_last', { when: ago() })}{#if news.rounds}&nbsp;· {t('away_rounds', { n: news.rounds })}{/if}
		</p>
		{#if lobby.mine}<p class="mb-3 font-semibold">{t(lobby.together ? 'all_turn' : 'your_turn')}</p>
		{:else if lobby.together && lobby.waiting.length}<p class="mb-3">
				{t('still_playing')}
				{lobby.waiting.map((id) => s.seats[id].name).join(', ')}
			</p>
		{:else if activeSeat(s)}<p class="mb-3">{t('not_your_turn', { name: s.seats[activeSeat(s)!].name })}</p>{/if}
		<ul class="space-y-1">
			{#each news.lines as { e, mine }, i (e.seq)}
				<li
					class="rise flex gap-2.5 rounded-lg border p-2 {mine ? 'border-accent/40 bg-accent/8' : 'border-transparent'}"
					style:--i={i}
				>
					<span class="mt-0.5">
						{#if e.seat}<Badge seat={s.seats[e.seat]} size={20} />{:else}<Icon name="history" size={20} />{/if}
					</span>
					<div class="min-w-0 flex-1">
						<p class="break-words"><Say text={sentence(entry(e), s)} /></p>
						<p class="hint flex flex-wrap gap-x-3">
							{#if mine}<span>{t('away_mine')}</span>{/if}
							{#if e.data.hex !== undefined}<button
									type="button"
									class="hover:text-text underline"
									onclick={() => (onplace(e.data.hex), (open = false))}
								>
									{t('show_place')}
								</button>{/if}
						</p>
					</div>
				</li>
			{/each}
		</ul>
		{#if news.more}<p class="hint mt-3">{t('away_more', { n: news.more })}</p>{/if}
		{#snippet footer()}
			<button type="button" class="btn" onclick={() => (onmore(), (open = false))}>
				<Icon name="history" />{t('away_all')}
			</button>
			<button type="button" class="btn main" onclick={() => (open = false)}>{t('away_go')}</button>
		{/snippet}
	</Modal>
{/if}
