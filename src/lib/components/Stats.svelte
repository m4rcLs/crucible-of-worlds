<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { raceColor } from '#lib/colors.ts';
	import { alive, hexesOf, leaning, livingAvatars } from '#lib/engine/index.ts';
	import { costKeys } from '#lib/engine/settings.ts';
	import { terrains } from '#lib/engine/catalog.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Points from './Points.svelte';
	/** The world in numbers. */
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const seats = $derived(
		Object.values(s.seats)
			.map((p) => ({ p, all: Object.values(p.spent).reduce((n, x) => n + (x ?? 0), 0) }))
			.sort((a, b) => b.all - a.all)
	);
	const most = $derived(Math.max(1, ...seats.map((x) => x.all)));
	const races = $derived(
		alive(s.races)
			.map((r) => ({
				r,
				land: hexesOf(s, r.id).length,
				cities: alive(s.cities).filter((c) => c.race === r.id && c.level > 0).length,
				armies: alive(s.armies).filter((c) => c.race === r.id).length
			}))
			.sort((a, b) => b.land - a.land)
	);
	const land = $derived(Math.max(1, ...races.map((x) => x.land)));
	const total = $derived(s.map?.terrain.length ?? 1);
	const ground = $derived(
		terrains
			.map((x) => ({ x, n: s.map?.terrain.filter((y) => y === x).length ?? 0 }))
			.filter((y) => y.n)
			.sort((a, b) => b.n - a.n)
	);
	const moods = $derived.by(() => {
		const list = [...alive(s.races), ...alive(s.cities), ...livingAvatars(s)];
		return (['lawful', 'neutral', 'chaotic'] as const).map((k) => ({
			k,
			n: list.filter((x) => leaning(x.align) === k).length,
			land: s.map?.align.filter((v) => leaning(v) === k).length ?? 0
		}));
	});
	const top = (spent: Record<string, number | undefined>) =>
		costKeys
			.filter((k) => spent[k])
			.sort((a, b) => spent[b]! - spent[a]!)
			.slice(0, 3);
	const counts = $derived([
		['things_race', races.length],
		['things_city', alive(s.cities).filter((c) => c.level > 0).length],
		['ruins', alive(s.cities).filter((c) => !c.level).length],
		['things_avatar', livingAvatars(s).length],
		['things_order', alive(s.orders).length],
		['things_army', alive(s.armies).length],
		['things_artifact', alive(s.artifacts).length]
	] as const);
</script>

{#snippet bar(share: number, color: string)}
	<span class="bg-raised block h-2.5 overflow-hidden rounded-full">
		<span class="block h-full rounded-full" style:width="{Math.max(1, share * 100)}%" style:background={color}></span>
	</span>
{/snippet}

<div class="space-y-8 p-4">
	<dl class="grid grid-cols-3 gap-3 sm:grid-cols-4">
		{#each counts as [k, n] (k)}<div>
				<dt class="hint">{t(k)}</dt>
				<dd class="font-serif text-2xl font-semibold">{n}</dd>
			</div>{/each}
	</dl>
	<section>
		<h2 class="mb-2">{t('stats_spent')}</h2>
		<ul class="space-y-3">
			{#each seats as { p, all } (p.id)}
				<li>
					<div class="flex items-center gap-2">
						<Badge seat={p} size={20} /><span class="flex-1">{p.name}</span><strong class="tabular-nums">
							<Points n={all} />
						</strong>
					</div>
					{@render bar(all / most, p.color)}
					{#if all}<p class="hint mt-0.5">
							{top(p.spent)
								.map((k) => `${t(`power_${k}`)} ${p.spent[k]}`)
								.join(' · ')}
						</p>{/if}
				</li>
			{/each}
		</ul>
	</section>
	{#if races.length && s.map}
		<section>
			<h2 class="mb-2">{t('stats_races')}</h2>
			<ul class="space-y-3">
				{#each races as x (x.r.id)}
					<li>
						<div class="flex gap-2">
							<a class="flex-1" href="#race:{x.r.id}">{x.r.name}</a><span class="tabular-nums">
								{t('hexes_n', { n: x.land })}
							</span>
						</div>
						{@render bar(x.land / land, raceColor(s, x.r.id))}
						<p class="hint mt-0.5">{t('things_city')}: {x.cities} · {t('things_army')}: {x.armies}</p>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	<section>
		<h2 class="mb-2">{t('stats_align')}</h2>
		<table class="w-full">
			<thead>
				<tr class="hint text-left">
					<th class="font-normal"></th><th class="font-normal">{t('stats_beings')}</th>{#if s.map}<th
							class="font-normal"
						>
							{t('stats_land')}
						</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each moods as m (m.k)}<tr class="border-line border-t">
						<td class="py-1">{t(m.k)}</td><td class="tabular-nums">{m.n}</td>{#if s.map}<td class="tabular-nums">
								{m.land}
							</td>{/if}
					</tr>{/each}
			</tbody>
		</table>
	</section>
	{#if s.map}
		<section>
			<h2 class="mb-2">{t('terrains')}</h2>
			<ul class="grid gap-x-6 sm:grid-cols-2">
				{#each ground as g (g.x)}<li class="border-line flex justify-between border-t py-1">
						<span>{t(`terrain_${g.x}`)}</span><span class="tabular-nums">
							{g.n} <span class="hint">({Math.round((g.n / total) * 100)} %)</span>
						</span>
					</li>{/each}
			</ul>
		</section>
	{/if}
</div>
