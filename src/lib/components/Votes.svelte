<script lang="ts">
	import { pop, settle, unfold } from '#lib/client/motion.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { matter, proposal, subject } from '#lib/content/chronicle.ts';
	import { chosen, options, type Subject, type Vote } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';

	/** Open votes with the choice of everyone. Votes on battle bonuses appear in the battle itself. */
	let { filter = () => true, title = true }: { filter?: (v: Vote) => boolean; title?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const list = $derived(Object.values(s.votes).filter((v) => v.subject.k !== 'bonus' && filter(v)));
</script>

{#snippet plain(v: Vote)}
	{@const my = lobby.me ? chosen(v, lobby.me) : undefined}
	<p>{subject(v.subject, s)}</p>
	<p class="hint">
		{v.by ? t('vote_by', { name: s.seats[v.by]?.name ?? '?' }) : t('vote_app')}{v.unanimous
			? ` · ${t('vote_unanimous')}`
			: ''}
	</p>
	<div class="mt-1.5 flex flex-wrap items-center gap-2">
		{#if lobby.me && v.eligible.includes(lobby.me)}
			<button
				type="button"
				class="btn small"
				aria-pressed={my !== undefined && my >= 0}
				onclick={() => lobby.run({ do: 'vote', vote: v.id, yes: true })}
			>
				<Icon name="check" size={16} />{t('yes')}
			</button>
			<button
				type="button"
				class="btn small"
				aria-pressed={my === -1}
				onclick={() => lobby.run({ do: 'vote', vote: v.id, yes: false })}
			>
				<Icon name="close" size={16} />{t('no')}
			</button>
		{/if}
		<span class="flex items-center gap-1">
			{#each v.eligible as id (id)}
				<span
					class="relative"
					class:opacity-35={v.ballots[id] === undefined}
					title="{s.seats[id]?.name}: {t(
						v.ballots[id] === undefined ? 'vote_open' : chosen(v, id)! >= 0 ? 'yes' : 'no'
					)}"
				>
					<Badge seat={s.seats[id]} size={22} />
					{#if v.ballots[id] !== undefined}<span
							class="bg-panel absolute -right-1 -bottom-1 rounded-full {chosen(v, id)! >= 0 ? 'text-good' : 'text-bad'}"
						>
							<Icon name={chosen(v, id)! >= 0 ? 'check' : 'close'} size={11} />
						</span>{/if}
				</span>
			{/each}
		</span>
	</div>
{/snippet}
{#snippet poll(v: Vote, list: Subject[])}
	{@const my = lobby.me ? chosen(v, lobby.me) : undefined}
	{@const mine = !!lobby.me && v.eligible.includes(lobby.me)}
	<p>{matter(v.subject)}</p>
	<p class="hint">{t('poll_note')}</p>
	<ul class="mt-1.5 space-y-1.5">
		{#each [...list.map((x) => proposal(x)), t('poll_keep')] as text, n (n)}
			{@const i = n < list.length ? n : -1}
			{@const by = v.eligible.filter((id) => chosen(v, id) === i)}
			<li class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="btn small"
					aria-pressed={my === i}
					disabled={!mine}
					onclick={() => lobby.run({ do: 'vote', vote: v.id, option: i })}
				>
					{text}<strong class="tabular-nums">{by.length}</strong>
				</button>
				{#each by as id (id)}<span title={s.seats[id]?.name}><Badge seat={s.seats[id]} size={20} /></span>{/each}
			</li>
		{/each}
	</ul>
	{#if mine && my !== undefined && v.eligible.every((id) => v.ballots[id] !== undefined)}<button
			type="button"
			class="btn small mt-2"
			onclick={() => lobby.run({ do: 'vote', vote: v.id, option: my })}
		>
			<Icon name="dice" size={16} />{t('poll_coin')}
		</button>{/if}
	{#if v.eligible.some((id) => v.ballots[id] === undefined)}<p class="hint mt-1.5 flex flex-wrap items-center gap-1">
			{t('poll_open')}:
			{#each v.eligible.filter((id) => v.ballots[id] === undefined) as id (id)}<span title={s.seats[id]?.name}>
					<Badge seat={s.seats[id]} size={18} />
				</span>{/each}
		</p>{/if}
{/snippet}

{#if list.length}
	<section aria-label={t('votes')}>
		{#if title}<h3 class="mb-2 flex items-center gap-2"><Icon name="vote" />{t('votes')}</h3>{/if}
		<ul class="space-y-2">
			{#each list as v (v.id)}
				<li class="well p-2.5" in:pop out:unfold animate:settle>
					{#if options(v).length > 1}{@render poll(v, options(v))}{:else}
						{@render plain(v)}
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
