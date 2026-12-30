<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { pop, settle } from '#lib/client/motion.ts';
	import { MAX_NPCS, MAX_PLAYERS, npcs } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import NpcForm from './NpcForm.svelte';
	import PaperSeat from './PaperSeat.svelte';
	import Share from './Share.svelte';
	/** Who sits at the table, and what is played with. */
	let { onmenu }: { onmenu: () => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const off = $derived(!lobby.isLead);
	const full = $derived(lobby.members.length >= MAX_PLAYERS);
	let adding = $state(false);
	const rules = $derived([
		['gods', s.settings.rules.gods, (on: boolean) => ({ do: 'setting', path: 'rules.gods', value: on })],
		['goals', s.settings.rules.goals, (on: boolean) => ({ do: 'setting', path: 'rules.goals', value: on })],
		['fate', !!s.paper?.fate, (on: boolean) => ({ do: 'fate', on })]
	] as const);
</script>

<div class="flex h-dvh flex-col overflow-hidden">
	<header class="cloth top border-line flex items-center gap-3 border-b px-3 py-2">
		<a class="btn small icon" href="/" aria-label={t('home')} title={t('home')}><Icon name="home" size={18} /></a>
		<h1 class="min-w-0 flex-1 truncate text-xl">{s.name}</h1>
		<button type="button" class="btn small icon" aria-label={t('menu')} onclick={onmenu}>
			<Icon name="menu" size={18} />
		</button>
	</header>
	<main class="paper min-h-0 flex-1 scroll-y">
		<div class="mx-auto max-w-5xl p-4 lg:p-6">
			<h2 class="text-3xl">{t('paper_setup')}</h2>
			<p class="mt-1 mb-6 max-w-2xl text-lg">{t(off ? 'paper_setup_wait' : 'paper_setup_text')}</p>
			<div class="grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
				<div class="space-y-8">
					<section>
						<h3 class="mb-2">{t('players')}</h3>
						<ul class="mb-3 space-y-2">
							{#each lobby.members as p (p.id)}
								<li class="well flex items-center gap-3 p-2.5" in:pop animate:settle>
									<Badge seat={p} size={34} />
									<span class="min-w-0 flex-1">
										<strong class="block truncate text-lg leading-tight">{p.name}</strong>
										{#if p.npc}<span class="hint">{t('npc')}, {t(`temper_${p.npc.temper}`)}</span>
										{:else if p.id === s.host}<span class="hint">{t('paper_scribe')}</span>
										{:else if !p.table}<span class="hint">{t('paper_phone')}</span>{/if}
									</span>
									{#if lobby.isHost && p.id !== lobby.me}<button
											type="button"
											class="btn small icon"
											aria-label="{t('remove')}: {p.name}"
											title={t('remove')}
											onclick={() => lobby.run({ do: 'kick', seat: p.id })}
										>
											<Icon name="close" size={16} />
										</button>{/if}
								</li>
							{/each}
						</ul>
						{#if !off && !full}<PaperSeat />{/if}
					</section>
					{#if !off}
						<section>
							<h3 class="mb-1">{t('npcs')}</h3>
							<p class="hint mb-2">{t('paper_npc_note')}</p>
							{#if full || npcs(s).length >= MAX_NPCS}<p class="hint">{t('npc_most', { max: MAX_NPCS })}</p>
							{:else if adding}<NpcForm ondone={() => (adding = false)} />
							{:else}<button type="button" class="btn small" onclick={() => (adding = true)}>
									<Icon name="plus" size={16} />{t('npc_add')}
								</button>{/if}
						</section>
					{/if}
				</div>
				<div class="space-y-8">
					<section>
						<h3 class="mb-2">{t('paper_parts')}</h3>
						<ul class="space-y-3">
							{#each rules as [k, on, change] (k)}<li>
									<label class="flex items-start gap-2.5">
										<input
											type="checkbox"
											class="accent-accent mt-1 size-5 shrink-0"
											disabled={off}
											checked={on}
											onchange={(e) => lobby.run(change(e.currentTarget.checked))}
										/>
										<span>
											{t(k === 'fate' ? 'paper_fate' : `rule_${k}`)}<span class="hint block">{t(`paper_${k}_s`)}</span>
										</span>
									</label>
								</li>{/each}
						</ul>
						<p class="mt-3"><a href="/table" target="_blank">{t('help_table')}</a></p>
					</section>
					<details>
						<summary class="font-serif text-lg font-semibold">{t('paper_phones')}</summary>
						<p class="hint my-2">{t('paper_phones_text')}</p>
						<Share part="invite" />
					</details>
				</div>
			</div>
		</div>
	</main>
	{#if !off}
		<footer class="cloth bottom border-line border-t p-3">
			<button
				type="button"
				class="btn main mx-auto flex min-h-14 w-full max-w-5xl text-xl"
				disabled={lobby.busy}
				onclick={() => lobby.run({ do: 'begin' })}
			>
				<Icon name="check" size={24} />{t('paper_begin')}
			</button>
		</footer>
	{/if}
</div>
