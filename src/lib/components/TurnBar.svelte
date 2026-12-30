<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { activeSeat, people, teller } from '#lib/engine/index.ts';
	import { locale, t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import Term from './Term.svelte';
	import Say from './Say.svelte';
	import { points } from '#lib/client/points.ts';
	/** Whose turn it is, what ending it would mean, and the wish for the next age. */
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const turn = $derived(activeSeat(s));
	/** Finished before the others, while everyone plays at once. */
	const rest = $derived(lobby.together && !lobby.mine && lobby.waiting.length > 0);
	const played = $derived(!!lobby.me && s.order.includes(lobby.me));
	const power = $derived(lobby.seat?.power ?? 0);
	const bonus = $derived(
		power <= s.settings.power.low ? Math.min(s.settings.power.lowMax, (lobby.seat?.low ?? 0) + 1) : 0
	);
	const wish = $derived(!!lobby.me && s.ageWish.includes(lobby.me));
	const min = $derived(s.settings.ages.min[s.age]);
	const free = $derived(s.settings.ages.free[s.age]);
	const early = $derived(s.ageRound < min);
	const need = $derived(s.ageRound >= free ? 1 : Math.floor(people(s).filter((p) => p.inGame).length / 2) + 1);
	let now = $state(Date.now());
	$effect(() => {
		const i = setInterval(() => (now = Date.now()), 30_000);
		return () => clearInterval(i);
	});
	const since = $derived.by(() => {
		const m = Math.max(0, Math.round((now - s.turnAt) / 60_000));
		const f = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
		return m < 60
			? f.format(-m, 'minute')
			: m < 2880
				? f.format(-Math.round(m / 60), 'hour')
				: f.format(-Math.round(m / 1440), 'day');
	});
	const left = $derived(
		s.settings.turns.timer
			? Math.max(0, Math.ceil((s.turnAt + s.settings.turns.timer * 3_600_000 - now) / 3_600_000))
			: null
	);
</script>

<footer
	class="cloth bottom border-line {lobby.mine
		? 'mine'
		: ''} flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-3 py-2"
>
	{#if s.phase === 'finished'}
		<p class="flex-1"><strong>{t('finished')}</strong> {t('finished_text')}</p>
		{#if teller(s)}<a class="btn {teller(s)?.seat === lobby.me ? 'main' : ''}" href="/l/{lobby.id}/world#epilogue">
				<Icon name="pen" />{t(teller(s)?.seat === lobby.me ? 'epilogue_go' : 'epilogue')}
			</a>{/if}
		<a class="btn {teller(s)?.seat === lobby.me ? '' : 'main'}" href="/l/{lobby.id}/world">
			<Icon name="book" />{t('world_pages')}
		</a>
		{#if lobby.me && !Object.values(s.votes).some((v) => v.subject.k === 'reopen')}<button
				type="button"
				class="btn"
				onclick={() => lobby.run({ do: 'propose', subject: { k: 'reopen' } })}
			>
				{t('reopen')}
			</button>{/if}
	{:else}
		{#if lobby.mine}
			<p class="flex-1 max-sm:basis-full sm:min-w-72">
				<strong>{t(lobby.together ? 'all_turn' : 'your_turn')}</strong>
				<span class="hint">
					<Say text={t('keep_power', { n: points(power) })} />
					{#if bonus}<Term id="lowbonus" text={t('keep_bonus', { n: bonus })} />{:else}<Term
							id="lowbonus"
							text={t('keep_none')}
						/>{/if}
				</span>
				{#if left !== null && lobby.together}<span class="hint">{t('timer_left', { n: left })}</span>{/if}
			</p>
		{:else if rest}
			<div class="flex min-w-48 flex-1 flex-wrap items-center gap-x-3 gap-y-1 max-sm:basis-full">
				{#if played}<strong>{t('you_finished')}</strong>{/if}
				<span class="hint">{t('still_playing')}</span>
				{#each lobby.waiting as id (id)}
					{@const p = s.seats[id]}
					<span class="flex items-center gap-1.5">
						<Badge seat={p} size={22} />{p.name}
						{#if lobby.isLead}<button
								type="button"
								class="btn small"
								aria-label="{t('skip')}: {p.name}"
								onclick={() => confirm(t('skip_confirm', { name: p.name })) && lobby.run({ do: 'skip', seat: id })}
							>
								{t('skip')}
							</button>
						{:else if lobby.me && !p.npc && !lobby.present.includes(id)}<button
								type="button"
								class="btn small"
								onclick={() => lobby.run({ do: 'propose', subject: { k: 'skip', seat: id } })}
							>
								{t('propose_skip')}
							</button>{/if}
					</span>
				{/each}
				{#if left !== null}<span class="hint">{t('timer_left', { n: left })}</span>{/if}
			</div>
		{:else if turn}
			<p class="flex min-w-48 flex-1 items-center gap-2">
				<Badge seat={s.seats[turn]} size={22} />
				<span>
					{t('their_turn', { name: s.seats[turn].name })}
					<span class="hint">{since}{left !== null ? ` · ${t('timer_left', { n: left })}` : ''}</span>
				</span>
			</p>
			{#if lobby.isLead}<button
					type="button"
					class="btn small"
					onclick={() => confirm(t('skip_confirm', { name: s.seats[turn].name })) && lobby.run({ do: 'skip' })}
				>
					{t('skip')}
				</button>
			{:else if lobby.me && !s.seats[turn].npc && !lobby.present.includes(turn)}<button
					type="button"
					class="btn small"
					onclick={() => lobby.run({ do: 'propose', subject: { k: 'skip', seat: turn } })}
				>
					{t('propose_skip')}
				</button>{/if}
		{:else}
			<p class="flex-1"><strong>{t('stage_battles')}</strong> <span class="hint">{t('stage_battles_text')}</span></p>
		{/if}
		{#if lobby.seat?.inGame}
			<label
				class="flex items-center gap-2 text-sm max-sm:flex-1"
				title={t(s.age === 2 ? 'wish_end_note' : 'wish_note', { min, free })}
			>
				<input
					type="checkbox"
					class="accent-accent size-4"
					checked={wish}
					onchange={(e) => lobby.run({ do: 'ageWish', on: e.currentTarget.checked })}
				/>
				<span>
					{t(s.age === 2 ? 'wish_end' : 'wish_age')}
					<span class="hint">{s.ageWish.length}/{need}{early ? ` · ${t('wish_early', { n: min })}` : ''}</span>
				</span>
			</label>
		{/if}
		{#if lobby.mine}
			<button
				type="button"
				class="btn"
				disabled={!s.undo.length || lobby.busy}
				title={lobby.together ? t('undo_together') : undefined}
				onclick={() => lobby.run({ do: 'undo' })}
			>
				<Icon name="undo" /><span class="max-sm:sr-only">{t('undo')}</span>
			</button>
			<button type="button" class="btn main glint" disabled={lobby.busy} onclick={() => lobby.run({ do: 'endTurn' })}>
				{t(lobby.together ? 'finish_round' : 'end_turn')}<Icon name={lobby.together ? 'check' : 'right'} />
			</button>
		{:else if rest && played}
			<button type="button" class="btn" disabled={lobby.busy} onclick={() => lobby.run({ do: 'resume' })}>
				{t('go_on')}
			</button>
		{/if}
	{/if}
</footer>

<style>
	/* A line of light along the bar during the own turn. */
	footer::before {
		content: '';
		position: absolute;
		inset: -1px 0 auto;
		height: 2px;
		background: linear-gradient(90deg, transparent, var(--accent) 20% 80%, transparent);
		scale: 0 1;
		opacity: 0;
		transition:
			scale 0.7s var(--ease),
			opacity 0.4s;
	}
	footer.mine::before {
		scale: 1;
		opacity: 1;
	}
</style>
