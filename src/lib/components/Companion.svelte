<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { setMapView } from '#lib/client/map.ts';
	import { settle } from '#lib/client/motion.ts';
	import { entry } from '#lib/client/points.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { activeSeat, resting } from '#lib/engine/index.ts';
	import { sentence } from '#lib/content/chronicle.ts';
	import { locale, t } from '#lib/i18n.ts';
	import { DEEDS_MAX, type Deed } from '#lib/npc/rolls.ts';
	import Badge from './Badge.svelte';
	import Chronicle from './Chronicle.svelte';
	import Count from './Count.svelte';
	import Dice from './Dice.svelte';
	import Icon from './Icon.svelte';
	import MapPhoto from './MapPhoto.svelte';
	import PaperAge from './PaperAge.svelte';
	import PaperDeed from './PaperDeed.svelte';
	import PaperDice from './PaperDice.svelte';
	import PaperFate from './PaperFate.svelte';
	import PaperGoals from './PaperGoals.svelte';
	import PaperOracle from './PaperOracle.svelte';
	import PaperPower from './PaperPower.svelte';
	import PaperSetup from './PaperSetup.svelte';
	import PaperTally from './PaperTally.svelte';
	import Points from './Points.svelte';
	import Say from './Say.svelte';
	import WorldMenu from './WorldMenu.svelte';

	/**
	 * A companion world: the group plays on paper around one screen. Whoever leads the world records for everyone, and
	 * the page has to be readable from two metres away. Other devices show the same and can add stories.
	 */
	const lobby = getLobby();
	// Links in stories ask for the map. There is none, it lies on the table.
	setMapView(() => null);
	const s = $derived(lobby.s);
	const now = $derived(activeSeat(s));
	const god = $derived(now ? s.seats[now] : undefined);
	const ready = $derived(resting(s));
	const lead = $derived(lobby.isLead && s.phase === 'playing');
	const seats = $derived(
		(s.order.length ? [...s.order, ...lobby.members.map((p) => p.id).filter((id) => !s.order.includes(id))] : [])
			.concat(s.order.length ? [] : lobby.members.map((p) => p.id))
			.map((id) => s.seats[id])
			.filter((p) => p && !p.removed)
	);
	let open = $state<'' | 'dice' | 'deed' | 'oracle' | 'fate' | 'age' | 'menu'>('');
	let preset = $state<Deed | null>(null);
	/** Whose numbers are being set right. */
	let fixing = $state<string | null>(null);
	const close = () => ((open = ''), (preset = null));
	/** What this NPC god has already done in its turn. */
	const done = $derived(
		lobby.log.filter((e) => e.seat === now && e.round === s.round && e.age === s.age && e.data.key).length
	);
	/** The last thing that happened, in words. */
	const last = $derived(lobby.log.findLast((e) => e.seq >= s.startSeq && !['story', 'undo'].includes(e.type)));
	/** Events are rolled for from the second round of an age. */
	const omens = $derived(lead && !!s.paper?.fate && !ready && s.ageRound > 1);
</script>

{#if s.phase === 'waiting'}
	<PaperSetup onmenu={() => (open = 'menu')} />
{:else}
	<div class="flex h-dvh flex-col overflow-hidden">
		<header class="cloth top border-line flex items-center gap-2 border-b px-3 py-1.5 sm:gap-3">
			<a class="btn small icon" href="/" aria-label={t('home')} title={t('home')}><Icon name="home" /></a>
			<div class="min-w-0 flex-1">
				<h1 class="truncate text-lg leading-tight sm:text-xl">{s.name}</h1>
				<p class="truncate leading-tight font-semibold sm:text-lg" data-testid="time">
					{t(`age_${s.age}`)} · {t('round_n', { n: s.round })} · {t('year_n', { n: s.year.toLocaleString(locale()) })}
				</p>
			</div>
			{#if !lobby.online}<span class="chip text-bad" role="status">{t('reconnecting')}</span>{/if}
			<a class="btn small max-sm:!w-8 max-sm:!p-0" href="/l/{lobby.id}/world" title={t('world_pages')}>
				<Icon name="book" /><span class="max-sm:sr-only">{t('world_pages')}</span>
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
			<button
				type="button"
				class="btn small icon"
				aria-label={t('menu')}
				title={t('menu')}
				onclick={() => (open = 'menu')}
			>
				<Icon name="menu" />
			</button>
		</header>
		{#if lobby.warned}<p class="bg-raised text-bad px-3 py-1.5 text-center text-sm">{t('expiry_warning')}</p>{/if}

		<main class="paper min-h-0 flex-1 scroll-y" aria-label={t('table')}>
			<div class="mx-auto grid max-w-7xl grid-cols-1 gap-x-8 gap-y-6 p-4 lg:grid-cols-[3fr_2fr] lg:p-6">
				<div class="min-w-0 space-y-6">
					<section aria-live="polite" class="turn">
						{#if s.phase === 'finished'}
							<h2 class="big">{t('paper_over')}</h2>
							<p class="mt-2 text-lg">{t('paper_over_text')}</p>
							<div class="mt-4 flex flex-wrap gap-2">
								<a class="btn main" href="/l/{lobby.id}/world{s.epilogue ? '#epilogue' : ''}">
									<Icon name="book" />{t(s.epilogue ? 'epilogue' : 'world_pages')}
								</a>
								{#if lobby.isLead}<button type="button" class="btn" onclick={() => lobby.run({ do: 'reopen' })}>
										{t('reopen')}
									</button>{/if}
							</div>
						{:else if god}
							<p class="text-muted text-xl">{t('paper_turn')}</p>
							<h2 class="big flex flex-wrap items-center gap-x-[0.35em] break-words">
								<Badge seat={god} size={64} /><span class="min-w-0">{god.name}</span>
							</h2>
							<p class="power mt-2"><Points><Count value={god.power} /></Points></p>
							{#if god.npc && lead}
								<div class="mt-3 flex flex-wrap items-center gap-3">
									<button type="button" class="btn main" disabled={done >= DEEDS_MAX} onclick={() => (open = 'oracle')}>
										<Icon name="dice" />{t('paper_oracle', { name: god.name })}
									</button>
									<span class="hint">{t('paper_oracle_n', { n: done, max: DEEDS_MAX })}</span>
								</div>
							{/if}
						{:else}
							<h2 class="big">{t(s.round ? 'paper_next_round' : 'paper_first_round')}</h2>
							<p class="mt-2 text-lg">{t('paper_dice_text')}</p>
							{#if lead && s.round}<button type="button" class="btn mt-3" onclick={() => (open = 'age')}>
									<Icon name="clock" />{t(s.age === 2 ? 'paper_end' : 'paper_age')}
								</button>{/if}
						{/if}
					</section>

					{#if last && s.round}
						<div class="flex items-center gap-3" role="status">
							{#key last.seq}<p class="appear min-w-0 flex-1 text-lg break-words">
									<Say text={sentence(entry(last), s)} />
								</p>{/key}
							{#if lobby.isLead && s.undo.length}<button
									type="button"
									class="btn"
									disabled={lobby.busy}
									onclick={() => lobby.run({ do: 'undo' })}
								>
									<Icon name="undo" />{t('undo')}
								</button>{/if}
						</div>
					{/if}
					<ul class="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label={t('players')}>
						{#each seats as p (p.id)}
							{@const roll = p.inGame ? s.rolls[p.id] : undefined}
							<li
								class="well flex items-center gap-3 p-3 {p.id === now ? '!border-accent !bg-accent/10' : ''}"
								aria-current={p.id === now ? 'true' : undefined}
								animate:settle
							>
								<Badge seat={p} size={40} />
								<div class="min-w-0 flex-1">
									<p class="truncate font-serif text-2xl leading-tight font-semibold">{p.name}</p>
									<p class="hint flex flex-wrap items-center gap-x-2">
										{#if p.npc}<span>{t('npc')}, {t(`temper_${p.npc.temper}`)}</span>{/if}
										{#if !p.inGame && s.round}<span>{t('paper_next')}</span>{/if}
										{#if roll}<span class="flex items-center gap-1">
												<Dice values={roll.dice} size={18} quiet={!lobby.fresh.some((e) => e.type === 'round')} />
												{#if roll.bonus}+ {roll.bonus}{/if}
												{#if roll.goal}+ {roll.goal}{/if}
											</span>{/if}
										{#if ready && p.low}<span>{t('paper_low', { n: p.low })}</span>{/if}
									</p>
								</div>
								{#if lead}<button
										type="button"
										class="score btn ghost"
										aria-label="{t('paper_power')}: {p.name}, {p.power}"
										onclick={() => (fixing = p.id)}
									>
										<Points><Count value={p.power} /></Points>
									</button>{:else}<strong class="score"><Points><Count value={p.power} /></Points></strong>{/if}
							</li>
						{/each}
					</ul>
					<PaperGoals edit={lead} />
				</div>
				<div class="min-w-0 space-y-6">
					{#if s.settings.rules.gods && s.phase === 'playing'}<PaperTally edit={lead} />{/if}
					<MapPhoto small />
					<section>
						<h3 class="mb-1">{t('tab_chronicle')}</h3>
						<div class="-mx-3"><Chronicle short /></div>
					</section>
				</div>
			</div>
		</main>

		{#if lead}
			<footer class="cloth bottom border-line border-t p-2 sm:p-3">
				<div class="mx-auto flex max-w-7xl gap-2 sm:gap-3">
					<button
						type="button"
						class="btn deed {ready ? 'main' : ''}"
						disabled={!ready}
						onclick={() => (open = 'dice')}
					>
						<Icon name="dice" size={28} />{t('paper_dice')}
					</button>
					{#if omens}<button type="button" class="btn deed slim" onclick={() => (open = 'fate')}>
							<Icon name="omen" size={28} />{t('paper_fate')}
						</button>{/if}
					<button type="button" class="btn deed {god ? 'main' : ''}" onclick={() => (open = 'deed')}>
						<Icon name="command" size={28} />{t('paper_deed')}
					</button>
					<button
						type="button"
						class="btn deed"
						disabled={!god || lobby.busy}
						onclick={() => lobby.run({ do: 'endTurn' })}
					>
						<Icon name="check" size={28} />{t('end_turn')}
					</button>
				</div>
			</footer>
		{/if}
	</div>
{/if}

{#if open === 'menu'}<WorldMenu bind:open={() => true, (on) => !on && close()} />{/if}
{#if open === 'dice'}<PaperDice onclose={close} />{/if}
{#if open === 'deed'}{#key preset}<PaperDeed {preset} onclose={close} />{/key}{/if}
{#if open === 'oracle' && now}<PaperOracle
		seat={now}
		onclose={() => open === 'oracle' && close()}
		onpick={(deed) => ((preset = deed), (open = 'deed'))}
	/>{/if}
{#if open === 'fate'}<PaperFate onclose={close} />{/if}
{#if open === 'age'}<PaperAge onclose={close} />{/if}
{#if fixing && s.seats[fixing]}<PaperPower seat={fixing} onclose={() => (fixing = null)} />{/if}

<style>
	/* Sizes for a screen that stands on the table. */
	.big {
		font-size: clamp(2.6rem, 7vw, 5.5rem);
		line-height: 1.05;
	}
	.power {
		font-family: var(--font-serif);
		font-size: clamp(2.6rem, 6vw, 4.5rem);
		line-height: 1;
		font-weight: 600;
	}
	.score {
		font-family: var(--font-serif);
		font-size: 2.25rem;
		line-height: 1;
		font-weight: 600;
	}
	.deed {
		flex: 1 1 0;
		min-height: 4.5rem;
		font-size: clamp(1.05rem, 2.4vw, 1.6rem);
	}
	@media (max-width: 639px) {
		.deed {
			flex-direction: column;
			gap: 0.15rem;
			padding-inline: 0.25rem;
		}
		.turn :global(.big > span:first-child) {
			zoom: 0.7;
		}
	}
</style>
