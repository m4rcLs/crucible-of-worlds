<script lang="ts">
	import { untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { unfold } from '#lib/client/motion.ts';
	import { sentence } from '#lib/content/chronicle.ts';
	import { asked, stories, tales } from '#lib/content/lore.ts';
	import { readable } from '#lib/content/mentions.ts';
	import { locale, t } from '#lib/i18n.ts';
	import type { LogEntry } from '#lib/shared.ts';
	import Badge from './Badge.svelte';
	import Chat from './Chat.svelte';
	import Dice from './Dice.svelte';
	import Icon from './Icon.svelte';
	import Tale from './Tale.svelte';
	import Write from './Write.svelte';
	import Say from './Say.svelte';
	import PaperFix from './PaperFix.svelte';
	import Points from './Points.svelte';
	import { fixable } from '#lib/engine/index.ts';
	import { entry } from '#lib/client/points.ts';

	/** What happened, by age and round, in the reader's language. */
	let {
		short = false,
		onplace,
		only = null
	}: { short?: boolean; onplace?: (hex: number) => void; only?: ((e: LogEntry) => boolean) | null } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const TYPES: Record<string, string[]> = {
		land: ['land', 'river', 'landmark', 'climate', 'alignLand', 'catastrophe', 'spread', 'named', 'start', 'legacy'],
		peoples: [
			'race',
			'subrace',
			'city',
			'settle',
			'build',
			'grow',
			'advance',
			'order',
			'orderMove',
			'orderDeed',
			'cityDeed',
			'raceDeed',
			'align',
			'alignFree',
			'alliance',
			'peace',
			'artifact',
			'renamed',
			'event',
			'eventAlign',
			'eventSize',
			'lost',
			'told'
		],
		heroes: [
			'avatar',
			'avatarMove',
			'avatarDeed',
			'lead',
			'leadEnd',
			'take',
			'give',
			'challenge',
			'duel',
			'retreat',
			'fate',
			'level',
			'resurrect',
			'eventMark',
			'relicFound',
			'relicSought'
		],
		war: [
			'war',
			'army',
			'march',
			'reform',
			'declare',
			'hurry',
			'fail',
			'battle',
			'attackEmpty',
			'clash',
			'field',
			'ordersForced',
			'outcome'
		],
		fate: ['omen', 'omenGive', 'omenMove', 'omenUse', 'omenAverted', 'omenVoid', 'omenEnd', 'chance', 'chanceStopped'],
		table: [
			'voteOpen',
			'voteEnd',
			'undo',
			'join',
			'leave',
			'kick',
			'takeOver',
			'device',
			'npc',
			'host',
			'gm',
			'setting',
			'paletteAdd',
			'paletteDrop',
			'ageWish',
			'pledge',
			'endTurn',
			'worldName',
			'end',
			'reopen',
			'age',
			'deal',
			'gods',
			'goals',
			'goalNew',
			'goal',
			'prophecy',
			'prophecyTrue',
			'epilogue'
		]
	};
	let type = $state('');
	let who = $state('');
	let q = $state('');
	let count = $state(60);
	let open = $state<number | null>(null);
	let text = $state('');
	const told = $derived(stories(lobby.log));
	const starts = $derived.by(() => {
		const by = new Map<number, number>();
		for (const e of lobby.log) if (!by.has(e.cmd)) by.set(e.cmd, e.seq);
		return by;
	});
	const list = $derived.by(() => {
		const x = q.trim().toLowerCase();
		return lobby.log
			.filter((e) => {
				if (e.type === 'story' || (e.seq < s.startSeq && !only && !['join', 'npc', 'paletteAdd'].includes(e.type)))
					return false;
				if (only && !only(e)) return false;
				if (type && !TYPES[type].includes(e.type)) return false;
				if (short && !type && ['endTurn', 'pledge', 'ageWish'].includes(e.type) && !e.data.say) return false;
				if (who && e.seat !== who) return false;
				return (
					!x ||
					[sentence(e, s), ...tales(e, told).map((y) => `${asked(y)} ${readable(y.text, s)}`)]
						.join(' ')
						.toLowerCase()
						.includes(x)
				);
			})
			.toReversed();
	});
	const shown = $derived(list.slice(0, count));
	const comments = (seq: number) => lobby.chat.filter((c) => c.event === seq).length;
	/** Whoever leads a companion world writes for everyone at the table. */
	const scribe = (e: LogEntry) => lobby.isLead && fixable(s, e);
	const own = (e: LogEntry) =>
		((scribe(e) && e.data.story) || (told.get(e.seq) ?? []).find((x) => x.seat === lobby.me)?.text) ??
		(e.seat === lobby.me ? (e.data.story ?? '') : '');
	/** Entries that arrived while the reader was looking. */
	const start = untrack(() => lobby.seq);
	const isNew = (e: LogEntry) => e.seq > start && lobby.fresh.some((x) => x.seq === e.seq);
	const toggle = (e: LogEntry) => {
		open = open === e.seq ? null : e.seq;
		text = own(e);
	};
	async function save(e: LogEntry) {
		const how = scribe(e) ? { do: 'fix', seq: e.seq, story: text } : { do: 'story', seq: e.seq, text };
		if ((await lobby.run(how)).ok) open = null;
	}
	async function object(e: LogEntry, k: 'object' | 'rollback') {
		const later = new Set(lobby.log.filter((x) => x.cmd >= e.cmd && !x.keep && x.type !== 'story').map((x) => x.cmd))
			.size;
		// What only NPC gods have done in this round, the lead takes back without a vote.
		const since = lobby.log.filter((x) => x.cmd >= e.cmd && !x.keep && !x.data.quiet && !/^vote/.test(x.type));
		const alone =
			lobby.isLead &&
			since.every((x) => (x.seat ? !!s.seats[x.seat]?.npc : x.type !== 'round')) &&
			since.some((x) => x.seat);
		const reason = prompt(t(alone ? 'npc_undo_ask' : k === 'object' ? 'object_ask' : 'rollback_ask', { n: later }));
		if (reason !== null) await lobby.run({ do: 'propose', subject: { k, seq: e.cmd, reason } });
	}
	const back = (e: LogEntry) =>
		lobby.me && !s.paper && s.phase !== 'waiting' && e.cmd >= s.startSeq && starts.get(e.cmd) !== undefined;
	const [day, hour, full] = [
		{ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
		{ hour: '2-digit', minute: '2-digit' },
		{ dateStyle: 'full', timeStyle: 'short' }
	].map((o) => new Intl.DateTimeFormat(locale(), o as Intl.DateTimeFormatOptions));
	/** Time of an entry in real life. Today needs no date. */
	const when = (at: number, exact = false) =>
		(exact ? full : new Date(at).toDateString() === new Date().toDateString() ? hour : day).format(at);
	const icon = (e: LogEntry) => Object.entries(TYPES).find(([, l]) => l.includes(e.type))?.[0];
	const ICON: Record<string, string> = {
		land: 'shape',
		peoples: 'peoples',
		heroes: 'avatar',
		war: 'swords',
		fate: 'omen',
		table: 'vote'
	};
</script>

<div class="p-3">
	<div class="mb-3 flex flex-wrap gap-1.5">
		<input
			class="field !w-auto min-w-24 flex-1"
			type="search"
			bind:value={q}
			placeholder={t('search')}
			aria-label={t('search')}
		/>
		<select class="field !w-auto max-w-36 flex-1" bind:value={type} aria-label={t('filter_type')}>
			<option value="">
				{t('filter_all')}
			</option>{#each Object.keys(TYPES).filter((k) => k !== 'fate' || s.director || s.paper?.fate) as k (k)}<option
					value={k}
				>
					{t(`filter_${k}`)}
				</option>{/each}
		</select>
		<select class="field !w-auto max-w-32 flex-1" bind:value={who} aria-label={t('filter_player')}>
			<option value="">{t('filter_everyone')}</option>{#each Object.values(s.seats) as p (p.id)}<option value={p.id}>
					{p.name}
				</option>{/each}
		</select>
	</div>
	{#if !list.length}<p class="hint">{t('chronicle_empty')}</p>{/if}
	<ol>
		{#each shown as e, i (e.seq)}
			{#if !i || shown[i - 1].round !== e.round || shown[i - 1].age !== e.age}
				<li class="paper sticky top-0 z-[1] py-1.5 font-serif font-semibold">
					{e.round
						? `${t(`age_${e.age}`)} · ${t('round_n', { n: e.round })} · ${t('year_n', { n: e.year.toLocaleString(locale()) })}`
						: t('before')}
				</li>
			{/if}
			<li class="border-line border-t py-1.5 {isNew(e) ? 'new' : ''}" id="e{e.seq}" in:unfold={{ on: isNew(e) }}>
				<div class="flex gap-2">
					<span class="mt-0.5">
						{#if e.seat}<Badge seat={s.seats[e.seat]} size={20} />{:else}<span class="text-muted">
								<Icon name={ICON[icon(e) ?? ''] ?? 'history'} size={20} />
							</span>{/if}
					</span>
					<div class="min-w-0 flex-1">
						<p class="break-words"><Say text={sentence(entry(e), s)} /></p>
						{#if e.type === 'clash' || e.type === 'duel'}
							<p class="mt-1 flex flex-wrap items-center gap-2 text-sm">
								<Dice values={e.data.da} quiet size={18} /><span>:</span><Dice values={e.data.dd} quiet size={18} />
							</p>
						{/if}
						{#if e.data.reason}<p class="hint">{t('reason')}: {e.data.reason}</p>{/if}
						{#each tales(e, told) as x, n (n)}<Tale of={x} by={x.seat !== e.seat} />{/each}
						<div class="text-muted mt-0.5 flex flex-wrap gap-x-3 text-sm">
							<time datetime={new Date(e.at).toISOString()} title={when(e.at, true)}>{when(e.at)}</time>
							{#if e.data.paid}<Points n={e.data.paid} />{/if}
							{#if e.data.hex !== undefined && onplace}<button
									type="button"
									class="hover:text-text underline"
									onclick={() => onplace(e.data.hex)}
								>
									{t('show_place')}
								</button>{/if}
							{#if lobby.me && e.seq >= s.startSeq}<button
									type="button"
									class="hover:text-text underline"
									aria-expanded={open === e.seq}
									onclick={() => toggle(e)}
								>
									{t('details')}{comments(e.seq) ? ` (${comments(e.seq)})` : ''}
								</button>{/if}
						</div>
						{#if open === e.seq}
							<div class="well mt-2 space-y-3 p-2.5" transition:unfold>
								<div>
									<span class="label" aria-hidden="true">{t('story')}</span>
									<Write bind:value={text} max={4000} label={t('story')} placeholder={t('story_eg')} hint />
								</div>
								<button type="button" class="btn small" onclick={() => save(e)}>{t('save')}</button>
								<div>
									<h4 class="label">{t('comments')}</h4>
									<Chat event={e.seq} compact />
								</div>
								{#if scribe(e)}<PaperFix of={e} ondone={() => (open = null)} />{/if}
								{#if back(e)}
									<div class="flex flex-wrap gap-2">
										<button type="button" class="btn small" onclick={() => object(e, 'object')}>
											<Icon name="flag" size={16} />{t('object')}
										</button>
										<button type="button" class="btn small" onclick={() => object(e, 'rollback')}>
											<Icon name="undo" size={16} />{t('rollback')}
										</button>
									</div>
								{/if}
							</div>
						{/if}
					</div>
				</div>
			</li>
		{/each}
	</ol>
	{#if list.length > count}<button type="button" class="btn mt-3 w-full" onclick={() => (count += 100)}>
			{t('show_more')}
		</button>{/if}
</div>

<style>
	/* A new entry glows for a moment, like fresh ink. */
	.new {
		position: relative;
	}
	.new::before {
		content: '';
		position: absolute;
		z-index: 0;
		inset: 0 -0.75rem;
		background: linear-gradient(90deg, color-mix(in oklab, transparent, var(--accent) 34%), transparent 85%);
		pointer-events: none;
		opacity: 0;
		animation: ink 2.4s ease-out;
	}
	@keyframes ink {
		0%,
		25% {
			opacity: 1;
		}
	}
</style>
