<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { tip } from '#lib/client/tip.svelte.ts';
	import { getTool } from '#lib/client/tool.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { isTerm } from '#lib/content/glossary.ts';
	import { activeSeat, choosing, explain, ideas, type Option } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Count from './Count.svelte';
	import ActionForm from './ActionForm.svelte';
	import Goals from './Goals.svelte';
	import Icon from './Icon.svelte';
	import PendingList from './PendingList.svelte';
	import Pledge from './Pledge.svelte';
	import Term from './Term.svelte';
	import Points from './Points.svelte';
	import { refusal } from '#lib/client/points.ts';

	const lobby = getLobby();
	const tool = getTool();
	const s = $derived(lobby.s);
	const options = $derived(lobby.me ? explain(s, lobby.me) : []);
	const tips = $derived(lobby.me && lobby.mine ? ideas(s, lobby.me) : []);
	const groups = ['shape', 'peoples', 'command', 'advance', 'fate'] as const;
	const now = $derived(activeSeat(s));
	const roll = $derived(lobby.me ? s.rolls[lobby.me] : undefined);
	/** Coming back from a form, the list slides in from the other side. */
	let used = $state(false);
	$effect(() => {
		if (tool.key) used = true;
	});
	const lock = (o: Option) => (o.lock ? t(`lock_${o.lock.code.slice(4)}`, refusal(o.lock.code, o.lock.params)) : '');
	const about = (o: Option) => ({
		title: t(`power_${o.key}`),
		text: t(`tip_${o.key}`) + (o.lock ? `\n\n${lock(o)}` : ''),
		glossary: o.key.endsWith('Land') && o.key !== 'shapeLand' ? o.key.slice(0, -4) : isTerm(o.key) ? o.key : undefined
	});
</script>

{#if tool.key && lobby.mine}
	{#key tool.key}<div class="from-right flex h-full flex-col">
			<div class="min-h-0 flex-1"><ActionForm /></div>
			<Goals ready />
		</div>{/key}
{:else}
	<div class="h-full scroll-y p-3 {used ? 'from-left' : ''}">
		<div class="mb-3 flex items-baseline gap-2">
			<span class="font-serif text-4xl font-semibold" style:--gap="3.9rem">
				<Points><Count value={lobby.seat?.power ?? 0} delta /></Points>
			</span>
			<Term id="power" />
			{#if roll}<span class="hint ml-auto" title={t('dice')}>
					{roll.dice.join(' + ')}{roll.bonus ? ` + ${roll.bonus}` : ''}{roll.goal ? ` + ${roll.goal}` : ''}
				</span>{/if}
		</div>
		{#if !lobby.mine && lobby.together && lobby.waiting.length && lobby.seat?.inGame}<p class="hint mb-3">
				{t('finished_wait')}
			</p>{:else if !lobby.mine && now}<p class="hint mb-3">{t('not_your_turn', { name: s.seats[now].name })}</p>{/if}
		{#if !lobby.seat?.inGame}<p class="hint mb-3">{t('waiting_round')}</p>{/if}
		{#if tips.length}
			<section class="well !border-accent/40 !bg-accent/8 mb-4 p-3">
				<h3 class="mb-1.5">{t('ideas')}</h3>
				<div class="space-y-1.5">
					{#each tips as k (k)}
						<button type="button" class="block w-full text-left" onclick={() => tool.start(k)}>
							<strong class="underline">{t(`power_${k}`)}</strong><span class="hint block">{t(`idea_${k}`)}</span>
						</button>
					{/each}
				</div>
			</section>
		{/if}
		{#if lobby.me && lobby.own?.gods.length === 2 && choosing(s, lobby.me)}
			<button type="button" class="btn main mb-4 w-full" onclick={() => (ui.god = true)}>
				<Icon name="god" />{t('god_choose_open')}
			</button>
		{/if}
		<Goals />
		<PendingList />
		{#each groups as g (g)}
			<section class="mb-4">
				<h3 class="mb-1 flex items-center gap-2"><Icon name={g} />{t(`group_${g}`)}</h3>
				<ul>
					{#each options.filter((o) => o.group === g) as o (o.key)}
						<li class="flex items-center">
							<button
								type="button"
								class="row flex min-h-9 flex-1 items-center gap-2 rounded-lg px-2 text-left {o.can ? '' : 'text-muted'}"
								aria-disabled={!o.can}
								onclick={() => o.can && tool.start(o.key)}
								{@attach tip(() => about(o))}
							>
								<span class="flex-1">{t(`power_${o.key}`)}</span>
								{#if o.lock && !['lockTurn', 'lockPower', 'lockBattles'].includes(o.lock.code)}<Icon
										name="lock"
										size={14}
									/>{/if}
								<span class="tabular-nums {o.can ? 'font-semibold' : ''}"><Points n={o.price} column /></span>
							</button>
							<button
								type="button"
								class="text-muted hover:text-text grid size-9 place-items-center"
								aria-label="{t('explain')}: {t(`power_${o.key}`)}"
								{@attach tip(() => about(o), true)}
							>
								<Icon name="info" size={16} />
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		<Pledge />
		<button type="button" class="btn small mt-2" onclick={() => (ui.glossary = '')}>
			<Icon name="help" size={16} />{t('glossary')}
		</button>
	</div>
{/if}

<style>
	.row {
		border: 1px solid transparent;
		transition:
			background-color 0.16s,
			border-color 0.16s,
			box-shadow 0.16s,
			padding 0.22s var(--ease);
	}
	.row:not([aria-disabled='true']):is(:hover, :focus-visible) {
		padding-left: 0.8rem;
		border-color: var(--line);
		background: linear-gradient(var(--sheen), transparent) var(--raised);
		box-shadow:
			inset 0 1px 0 var(--edge),
			0 2px 5px var(--well);
	}
</style>
