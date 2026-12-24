<script lang="ts">
	import { settle, unfold } from '#lib/client/motion.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import type { Pending } from '#lib/engine/index.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import { getMapView } from '#lib/client/map.ts';
	import Say from './Say.svelte';
	import { points } from '#lib/client/points.ts';
	/** What has been declared but not happened yet. */
	const lobby = getLobby();
	const view = getMapView();
	const s = $derived(lobby.s);
	const list = $derived(Object.values(s.pending).sort((a, b) => a.due - b.due));
	const price = $derived(s.settings.extra.hurry);
	const where = (p: Pending) => (p.action.to ?? p.action.hexes?.[0] ?? p.action.hex) as number | undefined;
	const name = (p: Pending) =>
		p.attack
			? t('attack')
			: t(
					`power_${p.action.do === 'alignLand' ? (p.action.dir > 0 ? 'purifyLand' : 'corruptLand') : p.action.do === 'align' ? (p.action.dir > 0 ? 'purify' : 'corrupt') : p.action.do}`
				);
	const can = (p: Pending) =>
		lobby.mine && p.due - 1 >= Math.max(p.declared + (p.attack ? s.settings.limits.attackMin : 0), s.round);
</script>

{#if list.length}
	<section class="mb-4">
		<h3 class="mb-1.5 flex items-center gap-2"><Icon name="clock" />{t('pending')}</h3>
		<ul class="space-y-1.5">
			{#each list as p (p.id)}
				<li class="well flex flex-wrap items-center gap-2 p-2" transition:unfold animate:settle>
					<Badge seat={s.seats[p.seat]} size={20} />
					<button
						type="button"
						class="min-w-0 flex-1 text-left"
						onclick={() => where(p) !== undefined && view()?.centre(where(p)!)}
					>
						{name(p)}: {s.armies[p.action.army]?.name ?? p.action.name ?? ''}
						<span class="hint block">
							{p.due <= s.round
								? t('due_now')
								: t(p.due - s.round === 1 ? 'due_one' : 'due_in', { n: p.due - s.round })}
						</span>
					</button>
					{#if can(p)}<button type="button" class="btn small" onclick={() => lobby.run({ do: 'hurry', pending: p.id })}>
							<Say text={t('hurry', { n: points(price) })} />
						</button>{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
