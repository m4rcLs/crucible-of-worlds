<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { tip } from '#lib/client/tip.svelte.ts';
	import { getTool } from '#lib/client/tool.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { isTerm } from '#lib/content/glossary.ts';
	import { activeSeat, explain, ideas, type Option } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import ActionForm from './ActionForm.svelte';
	import Icon from './Icon.svelte';
	import PendingList from './PendingList.svelte';
	import Pledge from './Pledge.svelte';
	import Term from './Term.svelte';

	const lobby = getLobby();
	const tool = getTool();
	const s = $derived(lobby.s);
	const options = $derived(lobby.me ? explain(s, lobby.me) : []);
	const tips = $derived(lobby.me && lobby.mine ? ideas(s, lobby.me) : []);
	const groups = ['shape', 'peoples', 'command', 'advance', 'fate'] as const;
	const now = $derived(activeSeat(s));
	const roll = $derived(lobby.me ? s.rolls[lobby.me] : undefined);
	const lock = (o: Option) => (o.lock ? t(`lock_${o.lock.code.slice(4)}`, o.lock.params) : '');
	const about = (o: Option) => ({
		title: t(`power_${o.key}`),
		text: t(`tip_${o.key}`) + (o.lock ? `\n\n${lock(o)}` : ''),
		glossary: o.key.endsWith('Land') && o.key !== 'shapeLand' ? o.key.slice(0, -4) : isTerm(o.key) ? o.key : undefined
	});
</script>

{#if tool.key && lobby.mine}
	{#key tool.key}<ActionForm />{/key}
{:else}
	<div class="h-full overflow-y-auto p-3">
		<div class="mb-3 flex items-baseline gap-2">
			<span class="font-serif text-4xl font-semibold tabular-nums">{lobby.seat?.power ?? 0}</span>
			<Term id="power" />
			{#if roll}<span class="hint ml-auto" title={t('dice')}>
					{roll.dice.join(' + ')}{roll.bonus ? ` + ${roll.bonus}` : ''}
				</span>{/if}
		</div>
		{#if !lobby.mine && now}<p class="hint mb-3">{t('not_your_turn', { name: s.seats[now].name })}</p>{/if}
		{#if !lobby.seat?.inGame}<p class="hint mb-3">{t('waiting_round')}</p>{/if}
		{#if tips.length}
			<section class="border-accent/40 bg-accent/8 mb-4 rounded-xl border p-3">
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
		<PendingList />
		{#each groups as g (g)}
			<section class="mb-4">
				<h3 class="mb-1 flex items-center gap-2"><Icon name={g} />{t(`group_${g}`)}</h3>
				<ul>
					{#each options.filter((o) => o.group === g) as o (o.key)}
						<li class="flex items-center">
							<button
								type="button"
								class="hover:bg-raised flex min-h-9 flex-1 items-center gap-2 rounded-lg px-2 text-left {o.can
									? ''
									: 'text-muted'}"
								aria-disabled={!o.can}
								onclick={() => o.can && tool.start(o.key)}
								{@attach tip(() => about(o))}
							>
								<span class="flex-1">{t(`power_${o.key}`)}</span>
								{#if o.lock && !['lockTurn', 'lockPower', 'lockBattles'].includes(o.lock.code)}<Icon
										name="lock"
										size={14}
									/>{/if}
								<span class="tabular-nums {o.can ? 'font-semibold' : ''}">{o.price}</span>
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
