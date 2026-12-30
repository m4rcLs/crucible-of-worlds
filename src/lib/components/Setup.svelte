<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { setMapView } from '#lib/client/map.ts';
	import { pop, settle } from '#lib/client/motion.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { generate } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import type { MapView } from '#lib/map/view.ts';
	import Badge from './Badge.svelte';
	import Chat from './Chat.svelte';
	import Icon from './Icon.svelte';
	import MapBox from './MapBox.svelte';
	import Modal from './Modal.svelte';
	import Rich from './Rich.svelte';
	import SetupLands from './SetupLands.svelte';
	import SetupMap from './SetupMap.svelte';
	import SetupPalette from './SetupPalette.svelte';
	import SetupRaces from './SetupRaces.svelte';
	import SetupWaiting from './SetupWaiting.svelte';
	import Votes from './Votes.svelte';
	import WorldMenu from './WorldMenu.svelte';

	const lobby = getLobby();
	let view = $state<MapView | null>(null);
	setMapView(() => view);
	const s = $derived(lobby.s);
	const steps = ['waiting', 'palette', 'races', 'lands', 'map'] as const;
	const at = $derived(steps.indexOf(s.phase as 'waiting'));
	// The generator runs in the browser with the same seed, so everyone sees the same map.
	const preview = $derived(s.imported && s.map ? s.map : generate({ settings: s.settings, lands: s.lands }, s.gen));
	const waiting = $derived(lobby.people.filter((p) => !p.ready));
	const blocked = $derived(s.phase === 'palette' && !s.palette.done);
	let menu = $state(false);
	let chat = $state(false);
	let read = $state(lobby.chat.length);
	const unread = $derived(lobby.chat.filter((x) => x.event === null).length - read);
	$effect(() => {
		if (chat) read = lobby.chat.filter((x) => x.event === null).length;
	});
	async function force() {
		if (waiting.length < 2 || confirm(t('advance_confirm'))) await lobby.run({ do: 'advance' });
	}
</script>

<div class="flex h-dvh flex-col overflow-hidden">
	<header class="cloth top border-line flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-2 sm:gap-x-4">
		<a class="btn small icon" href="/" aria-label={t('home')} title={t('home')}><Icon name="home" size={18} /></a>
		<h1 class="min-w-0 truncate text-xl max-sm:max-w-28">{s.name}</h1>
		<ol class="flex flex-1 flex-wrap items-center gap-1 text-sm">
			{#each steps as p, i (p)}
				<li class="flex items-center gap-1" aria-current={i === at ? 'step' : undefined}>
					{#if i}<span class="max-md:hidden"><Icon name="right" size={14} /></span>{/if}
					<span
						class="rounded-full px-2 py-0.5 whitespace-nowrap transition-colors duration-500 {i === at
							? 'bg-accent text-(--on-accent) font-semibold'
							: i < at
								? ''
								: 'text-muted'} {i === at ? '' : 'max-md:hidden'}"
					>
						{i + 1}
						{t(`phase_${p}`)}
					</span>
				</li>
			{/each}
		</ol>
		<button type="button" class="btn small relative" aria-pressed={chat} onclick={() => (chat = !chat)}>
			<Icon name="chat" size={16} /><span class="max-sm:sr-only">{t('chat')}</span>{#if unread > 0}<span
					class="bg-bad rounded-full px-1.5 text-xs text-white"
				>
					{unread}
				</span>{/if}
		</button>
		<button type="button" class="btn small" onclick={() => (ui.glossary = '')}>
			<Icon name="help" size={16} /><span class="max-sm:sr-only">{t('glossary')}</span>
		</button>
		<button type="button" class="btn small icon" aria-label={t('menu')} onclick={() => (menu = true)}>
			<Icon name="menu" size={18} />
		</button>
	</header>
	<div class="flex min-h-0 flex-1 flex-col md:flex-row">
		<main class="paper sheet min-h-0 w-full flex-1 scroll-y p-4 md:max-w-[42rem] md:flex-[3]">
			{#key s.phase}<div class="from-right">
					<h2 class="text-2xl">{t(`phase_${s.phase}`)}</h2>
					<p class="mt-1 mb-4">
						{#if s.phase === 'map' && s.before}{t('old_review', { name: s.before.name })}
						{:else}<Rich text={t(`phase_${s.phase}_text`)} />{/if}
					</p>
					{#if s.phase !== 'waiting' && s.phase !== 'palette'}
						<p class="hint mb-4">{s.gm ? t('decides_gm', { name: s.seats[s.gm].name }) : t('decides_vote')}</p>
					{/if}
					<div class="mb-5"><Votes /></div>
					{#if s.phase === 'waiting'}<SetupWaiting />
					{:else if s.phase === 'palette'}<SetupPalette />
					{:else if s.phase === 'races'}<SetupRaces />
					{:else if s.phase === 'lands'}<SetupLands />
					{:else}<SetupMap />{/if}
				</div>{/key}
		</main>
		<div
			class="border-line order-first h-[30dvh] min-w-0 border-b md:order-none md:h-auto md:flex-[4] md:border-b-0 md:border-l"
		>
			<MapBox game={{ ...s, map: preview }} map={preview} bind:view />
		</div>
	</div>
	<footer class="cloth bottom border-line flex flex-wrap items-center gap-3 border-t px-3 py-2">
		<ul class="flex flex-1 flex-wrap gap-2">
			{#each lobby.members as p (p.id)}
				<li class="chip" class:opacity-60={!p.npc && !lobby.present.includes(p.id)} in:pop animate:settle>
					<Badge seat={p} size={20} />{p.name}
					{#if p.npc}<span class="text-muted"><Icon name="god" size={16} label={t('npc')} /></span>{/if}
					{#if p.ready}<span class="text-good" in:pop><Icon name="check" size={16} label={t('ready')} /></span>{/if}
				</li>
			{/each}
		</ul>
		{#if lobby.isLead && waiting.length}<button type="button" class="btn" onclick={force}>{t('advance')}</button>{/if}
		<button
			type="button"
			class="btn main"
			aria-pressed={lobby.seat?.ready}
			disabled={blocked}
			onclick={() => lobby.run({ do: 'ready', on: !lobby.seat?.ready })}
		>
			<Icon name="check" />{t(lobby.seat?.ready ? 'ready_yes' : s.phase === 'map' ? 'ready_start' : 'ready_no')}
		</button>
	</footer>
</div>
{#if menu}<WorldMenu bind:open={menu} />{/if}
{#if chat}
	<Modal bind:open={chat} title={t('chat')}><div class="h-[60dvh]"><Chat /></div></Modal>
{/if}
