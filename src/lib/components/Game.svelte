<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { glide, pop, rise, settle } from '#lib/client/motion.ts';
	import { setMapView } from '#lib/client/map.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { setTool, Tool } from '#lib/client/tool.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { activeSeat, choosing, struck } from '#lib/engine/index.ts';
	import { omenText } from '#lib/content/omen.ts';
	import { locale, t } from '#lib/i18n.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { sentence } from '#lib/content/chronicle.ts';
	import { known } from '#lib/shared.ts';
	import type { MapView } from '#lib/map/view.ts';
	import ActionPanel from './ActionPanel.svelte';
	import AgeDialog from './AgeDialog.svelte';
	import GodChoice from './GodChoice.svelte';
	import GodPanel from './GodPanel.svelte';
	import Modal from './Modal.svelte';
	import Reveal from './Reveal.svelte';
	import Badge from './Badge.svelte';
	import BattleDialog from './BattleDialog.svelte';
	import Count from './Count.svelte';
	import Chat from './Chat.svelte';
	import Chronicle from './Chronicle.svelte';
	import HexPanel from './HexPanel.svelte';
	import Icon from './Icon.svelte';
	import Intro from './Intro.svelte';
	import MapBox from './MapBox.svelte';
	import OmenCard from './OmenCard.svelte';
	import RoundCard from './RoundCard.svelte';
	import Away from './Away.svelte';
	import StoryQuestion from './StoryQuestion.svelte';
	import TurnBanner from './TurnBanner.svelte';
	import TurnBar from './TurnBar.svelte';
	import Votes from './Votes.svelte';
	import WorldMenu from './WorldMenu.svelte';
	import Points from './Points.svelte';

	const lobby = getLobby();
	const tool = new Tool(lobby);
	setTool(tool);
	let view = $state<MapView | null>(null);
	setMapView(() => view);
	const s = $derived(lobby.s);
	let selected = $state(-1);
	let side = $state<'place' | 'chronicle' | 'gods' | 'chat'>('chronicle');
	const sides = $derived((['place', 'chronicle', 'gods', 'chat'] as const).filter((x) => x !== 'gods' || s.gods));
	$effect(() => {
		if (!s.gods && side === 'gods') side = 'chronicle';
	});
	/** On small screens one part is visible at a time. */
	let part = $state<'map' | 'actions' | 'side'>('map');
	let menu = $state(false);
	let dice = $state(false);
	/** A story is being written. The dice wait until it is told. */
	let telling = $state(false);
	let age = $state(-1);
	let battle = $state<string | null>(null);
	/** What the Director has announced, and whether its card is open. */
	const omen = $derived(s.phase === 'playing' ? (s.director?.omen ?? null) : null);
	let omens = $state(false);
	/** Another place it could be sent to. */
	let detour = $state<number[]>([]);
	const announced = $derived(omen?.id);
	$effect(() => {
		// The card belongs to one omen. The next one is told by the dice of its round.
		void announced;
		omens = false;
	});
	$effect(() => {
		if (!omens) detour = [];
	});
	let intro = $state(false);
	let end = $state(false);
	/** A fresh pair of gods asks for a choice by itself, once per draw. */
	const draw = $derived(lobby.me && lobby.own?.gods.length === 2 && choosing(s, lobby.me) ? (s.gods?.deal ?? 0) : 0);
	$effect(() => {
		if (draw) ui.god = true;
		else ui.god = false;
	});
	/** The panels take their places, unless the whole page is just being turned. */
	const enter = !ui.turning;
	const turn = $derived(lobby.together ? null : activeSeat(s));
	/** Players who have finished while others still play. */
	const finished = $derived(
		lobby.together && lobby.acting.length ? s.order.filter((id) => !lobby.acting.includes(id)) : []
	);
	const votes = $derived(
		Object.values(s.votes).filter(
			(v) => lobby.me && v.eligible.includes(lobby.me) && v.ballots[lobby.me] === undefined && v.subject.k !== 'bonus'
		).length
	);
	const seats = $derived(
		(s.order.length ? s.order : lobby.members.map((p) => p.id)).map((id) => s.seats[id]).filter((p) => p && !p.removed)
	);
	const battles = $derived(Object.values(s.battles));
	const lines = $derived(lobby.chat.filter((x) => x.event === null).length);
	let read = $state(untrack(() => lines));
	$effect(() => {
		if (side === 'chat') read = lines;
	});
	onMount(() => {
		if (!prefs.seen.includes('intro')) intro = true;
		const target = location.hash.match(/^#hex=(\d+)$/);
		if (target) {
			selected = Number(target[1]);
			setTimeout(() => view?.centre(selected, true), 100);
			side = 'place';
		}
	});
	$effect(() => {
		const list = lobby.fresh;
		untrack(() => {
			// What the group takes back must not simply vanish.
			const back = list.find((e) => e.type === 'undo' && known(e));
			if (back) toast(sentence(back, s));
			if (list.some((e) => e.type === 'round')) dice = true;
			const next = list.find((e) => e.type === 'age');
			if (next) age = next.data.age;
			if (list.some((e) => e.type === 'gods' && e.age === 2 && e.data.list.length)) end = true;
			// A battle opens by itself for the players who take part.
			const b = Object.values(s.battles).find(
				(x) => (x.att === lobby.me || x.def === lobby.me) && list.some((e) => e.data.battle === x.id)
			);
			if (b) battle = b.id;
		});
	});
	// The tool belongs to the own turn.
	$effect(() => {
		if (!lobby.mine) untrack(() => tool.stop());
	});
	$effect(() => {
		if (tool.key) part = tool.mode ? untrack(() => part) : 'actions';
	});
	function pick(hex: number) {
		if (tool.key && tool.pick(hex)) return;
		const small = matchMedia('(max-width: 1023px)').matches;
		// The same place again lets go of it. On small screens the panel lies over the map and has its own cross.
		if (hex === selected && !small) return void (selected = -1);
		selected = hex;
		side = 'place';
		if (small) part = 'side';
	}
	/** The name of a people leads to its card. */
	function people(_: string, hex: number) {
		selected = hex;
		side = 'place';
		if (matchMedia('(max-width: 1023px)').matches) part = 'side';
	}
	function place(h: number) {
		selected = h;
		view?.centre(h);
		if (matchMedia('(max-width: 639px)').matches) part = 'map';
	}
	const marks = $derived({
		selected: tool.key ? -1 : selected,
		area: tool.key ? (tool.hexes.length ? tool.hexes : tool.brush) : [],
		ok:
			!tool.key ||
			!tool.hexes.length ||
			!tool.check ||
			tool.check.ok ||
			['name', 'story', 'text', 'kind', 'missing', 'needReason', 'weakness'].includes(tool.check.code),
		targets: tool.key ? tool.targets : null,
		omen: omen && { hexes: detour.length ? detour : omen.hexes, mood: omen.mood },
		snap: !tool.key || !tool.mode || tool.mode === 'thing' || tool.mode === 'to'
	});
	function key(e: KeyboardEvent) {
		if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
		if (tool.key) tool.stop();
		else selected = -1;
	}
</script>

<svelte:window onkeydown={key} />

<div class="flex h-dvh flex-col overflow-hidden {enter ? 'enter' : ''}">
	<header class="cloth top border-line flex items-center gap-1.5 border-b px-3 py-1.5 sm:gap-3">
		<a class="btn small icon" href="/" aria-label={t('home')} title={t('home')}><Icon name="home" /></a>
		<div class="min-w-0">
			<h1 class="truncate text-lg leading-tight sm:text-xl">{s.name}</h1>
			<p class="hint truncate leading-tight">
				<span class="sm:hidden">{t('age_short', { n: s.age + 1 })}</span><span class="max-sm:hidden">
					{t(`age_${s.age}`)}
				</span>
				· {t('round_n', { n: s.round })}<span class="max-sm:hidden">
					&nbsp;· {t('year_n', { n: s.year.toLocaleString(locale()) })}
				</span>
			</p>
		</div>
		<ul
			class="glide flex min-w-20 flex-1 items-center gap-1.5 overflow-x-auto py-1"
			style:--round="99px"
			aria-label={t('players')}
			{@attach glide}
		>
			{#each seats as p (p.id)}
				{@const id = p.id}
				<li
					class="flex shrink-0 items-center gap-1.5 rounded-full border border-transparent py-0.5 pr-2.5 pl-0.5"
					animate:settle
					title="{p.name}: {t('points_n', { n: p.power })}, {p.npc
						? `${t('npc')}, ${t(`temper_${p.npc.temper}`)}`
						: t(lobby.present.includes(id) ? 'online' : 'away')}"
					aria-current={id === turn ? 'true' : undefined}
				>
					<span class="relative">
						<Badge seat={p} size={26} />{#if p.npc}<span
								class="bg-panel text-muted absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full"
							>
								<Icon name="god" size={12} label={t('npc')} />
							</span>{:else}<span
								class="border-panel absolute -right-0.5 transition-colors -bottom-0.5 size-2.5 rounded-full border-2 {lobby.present.includes(
									id
								)
									? 'bg-good'
									: 'bg-muted'}"
							></span>{/if}
					</span>
					<span class="max-w-24 truncate text-sm max-xl:hidden">{p.name}</span>
					{#if finished.includes(id)}<Icon name="check" size={14} label={t('has_finished')} />{/if}
					<span class="text-sm font-semibold"><Points><Count value={p.power} /></Points></span>
				</li>
			{/each}
		</ul>
		{#if !lobby.online}<span class="chip text-bad" role="status">{t('reconnecting')}</span>{/if}
		<button
			type="button"
			class="btn small icon"
			aria-label={t('dice')}
			title={t('dice')}
			onclick={() => (dice = !dice)}
		>
			<Icon name="dice" />
		</button>
		<a class="btn small max-sm:!w-8 max-sm:!p-0" href="/l/{lobby.id}/world" title={t('world_pages')}>
			<Icon name="book" /><span class="max-lg:sr-only">{t('world_pages')}</span>
		</a>
		<button
			type="button"
			class="btn small icon max-sm:hidden"
			aria-label={t('glossary')}
			title={t('glossary')}
			onclick={() => (ui.glossary = '')}
		>
			<Icon name="help" />
		</button>
		<button type="button" class="btn small icon" aria-label={t('menu')} title={t('menu')} onclick={() => (menu = true)}>
			<Icon name="menu" />
		</button>
	</header>
	{#if lobby.warned}<p class="bg-raised text-bad px-3 py-1.5 text-center text-sm">{t('expiry_warning')}</p>{/if}

	<div class="flex min-h-0 flex-1">
		{#if s.phase === 'playing'}
			<aside
				class="paper sheet from-left border-line min-h-0 border-r lg:w-72 lg:shrink-0 xl:w-80 {part === 'actions'
					? 'max-lg:w-full max-sm:w-full sm:max-lg:!w-80'
					: 'max-lg:hidden'}"
				aria-label={t('actions')}
			>
				<ActionPanel />
			</aside>
		{/if}
		<main class="relative isolate min-w-0 flex-1 {part === 'map' ? '' : 'max-sm:hidden'}">
			<MapBox
				game={s}
				{marks}
				bind:view
				onpick={pick}
				onrace={tool.key ? undefined : people}
				onhover={(h) => (tool.hover = h)}
			>
				{#if dice && !telling}<RoundCard
						onclose={() => (dice = false)}
						onomen={() => ((dice = false), (omens = true))}
					/>{/if}
				{#if omens && omen}<OmenCard
						{omen}
						bind:detour
						onclose={() => (omens = false)}
						onplace={(h) => view?.centre(h)}
					/>{:else if battles.length || omen}
					<div class="absolute top-3 left-3 z-10 grid gap-1.5">
						{#if omen}<button
								type="button"
								class="btn alarm {omen.mood < 0 ? 'border-bad text-bad' : ''}"
								in:pop
								aria-label={t('omen_show', { title: omenText(omen, 't') })}
								onclick={() => ((omens = true), (dice = false))}
							>
								<Icon name="omen" />{omenText(
									omen,
									't'
								)}{#if lobby.me && struck(s, omen).seats.includes(lobby.me)}<strong>· {t('battle_you')}</strong>{/if}
							</button>{/if}
						{#each battles as b (b.id)}
							<button type="button" class="btn alarm border-bad text-bad" in:pop onclick={() => (battle = b.id)}>
								<Icon name="swords" />{t(
									b.kind === 'duel' ? 'duel' : 'battle'
								)}{#if b.att === lobby.me || b.def === lobby.me}<strong>· {t('battle_you')}</strong>{/if}
							</button>
						{/each}
					</div>
				{/if}
				{#if tool.key && tool.hexes.length}
					<div class="absolute bottom-3 left-3 z-10 flex gap-2 lg:hidden" transition:rise>
						<button type="button" class="btn main" disabled={!tool.check?.ok} onclick={() => tool.confirm()}>
							<Icon name="check" />{t('confirm')} · <Points n={tool.price} />
						</button>
						<button type="button" class="btn sm:hidden" onclick={() => (part = 'actions')}>{t('details')}</button>
					</div>
				{/if}
				{#if tool.key && tool.count}<p
						class="card high pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 px-3 py-1 text-sm font-semibold tabular-nums"
						role="status"
					>
						{t('picked', { n: tool.count.n, max: tool.count.max })}
					</p>{/if}
				<TurnBanner />
				<StoryQuestion wait={dice} bind:busy={telling} onask={() => (dice = false)} />
			</MapBox>
		</main>
		<aside
			class="paper sheet from-right border-line flex min-h-0 flex-col border-l lg:w-76 lg:shrink-0 xl:w-88 {part ===
			'side'
				? 'max-lg:w-full sm:max-lg:!w-88'
				: 'max-lg:hidden'}"
			aria-label={t('details')}
		>
			{#if Object.values(s.votes).some((v) => v.subject.k !== 'bonus')}<div
					class="border-line max-h-[40%] scroll-y border-b p-3"
				>
					<Votes />
				</div>{/if}
			<div class="glide line border-line flex border-b" role="tablist" {@attach glide}>
				{#each sides as x (x)}
					<button
						type="button"
						role="tab"
						aria-selected={side === x}
						class="relative min-h-10 flex-1 px-2 text-sm font-semibold transition-colors {side === x
							? 'text-accent'
							: 'text-muted hover:text-text'}"
						onclick={() => (side = x)}
					>
						{t(`side_${x}`)}{#if x === 'chat' && lines > read && side !== 'chat'}<span
								class="bg-bad ml-1 inline-block rounded-full px-1.5 text-xs text-white"
								in:pop
							>
								{lines - read}
							</span>{/if}
					</button>
				{/each}
			</div>
			<div class="min-h-0 flex-1">
				{#key side}<div class="appear scroll-y h-full">
						{#if side === 'place'}<HexPanel
								hex={selected}
								onplace={place}
								onclose={() => ((selected = -1), part === 'side' && (part = 'map'))}
							/>
						{:else if side === 'chronicle'}<Chronicle short onplace={place} />
						{:else if side === 'gods'}<GodPanel />
						{:else}<Chat />{/if}
					</div>{/key}
			</div>
		</aside>
	</div>
	<TurnBar />
	<nav class="paper glide line border-line flex border-t lg:hidden" aria-label={t('views')} {@attach glide}>
		{#each [['map', 'world'], ['actions', 'brush'], ['side', 'book']] as const as [x, icon] (x)}
			{#if x !== 'actions' || s.phase === 'playing'}
				<button
					type="button"
					class="relative flex min-h-12 flex-1 items-center justify-center gap-1.5 text-sm transition-colors {part === x
						? 'text-accent font-semibold'
						: ''}"
					aria-pressed={part === x}
					onclick={() => (part = x)}
				>
					<Icon name={icon} />{t(`view_${x}`)}{#if x === 'side' && votes}<span
							class="bg-bad rounded-full px-1.5 text-xs text-white"
						>
							{votes}
						</span>{/if}
				</button>
			{/if}
		{/each}
	</nav>
</div>
{#if menu}<WorldMenu bind:open={menu} />{/if}
{#if battle && s.battles[battle]}<BattleDialog id={battle} onclose={() => (battle = null)} />{/if}
{#if intro}<Intro onclose={() => ((intro = false), prefs.done('intro'))} />{:else if lobby.away}<Away
		onplace={place}
		onmore={() => ((side = 'chronicle'), (part = part === 'map' ? 'side' : part))}
	/>{:else if age >= 0}<AgeDialog {age} onclose={() => (age = -1)} />{:else if end}
	<Modal patient title={t('reveal_title')} onclose={() => (end = false)}>
		<Reveal of={lobby.log.findLast((e) => e.type === 'gods')!} />
		<p class="mt-4">{t('epilogue_text')}</p>
		{#snippet footer()}<a class="btn main" href="/l/{lobby.id}/world#epilogue">
				<Icon name="book" />{t('epilogue')}
			</a>{/snippet}
	</Modal>
{:else if ui.god && draw}<GodChoice onclose={() => (ui.god = false)} />{/if}

<style>
	.alarm {
		animation: alarm 1.8s ease-in-out 4;
	}
	@keyframes alarm {
		50% {
			box-shadow:
				0 0 0 4px color-mix(in oklab, transparent, var(--bad) 30%),
				0 4px 14px color-mix(in oklab, transparent, var(--bad) 45%);
		}
	}
</style>
