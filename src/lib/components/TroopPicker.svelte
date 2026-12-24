<script lang="ts">
	import { capital, troopList, troopName } from '#lib/content/war.ts';
	import { badTroops, count, LEAST, most, suggestTroops, type Troop, type Troops } from '#lib/engine/field.ts';
	import { armySize, troopsKnown, type City } from '#lib/engine/index.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';

	/** Troops of a new army. Without a change the suggestion is used. */
	let { value = $bindable(), city }: { value: Troops | undefined; city: City } = $props();
	const s = $derived(getLobby().s);
	const size = $derived(armySize(city));
	const known = $derived(troopsKnown(s, city.race, city.id));
	const idea = $derived(suggestTroops(size, known));
	const now = $derived(value ?? idea);
	const left = $derived(size - count(now));
	const bad = $derived(badTroops(size, known, Object.fromEntries(Object.entries(now).filter(([, n]) => n))));
	// Another city has other troops.
	let last = '';
	$effect(() => {
		const k = `${city.id}:${size}:${known.join()}`;
		if (last && last !== k) value = undefined;
		last = k;
	});
	function step(x: Troop, dir: 1 | -1) {
		const n = now[x] ?? 0;
		// Groups smaller than the least number do not exist.
		const next = dir > 0 ? Math.max(LEAST, n + 1) : n <= LEAST ? 0 : n - 1;
		value = { ...$state.snapshot(now), [x]: Math.min(next, most(size, x)) };
	}
</script>

<fieldset>
	<legend class="label">{t('troops', { n: size })}</legend>
	{#if known.length < 2}
		<p>{troopList(idea)}</p>
		<p class="hint">{t('troops_learn')}</p>
	{:else}
		<ul class="space-y-1">
			{#each known as x (x)}
				<li class="flex items-center gap-2">
					<span class="flex-1">
						{capital(troopName(x))} <span class="hint">{t('troops_max', { max: most(size, x) })}</span>
					</span>
					<button
						type="button"
						class="btn icon small"
						disabled={!now[x]}
						aria-label={t('troops_less', { name: troopName(x) })}
						onclick={() => step(x, -1)}
					>
						<Icon name="minus" size={14} />
					</button>
					<strong class="w-7 text-center tabular-nums">{now[x] ?? 0}</strong>
					<button
						type="button"
						class="btn icon small"
						disabled={(now[x] ?? 0) >= most(size, x)}
						aria-label={t('troops_more', { name: troopName(x) })}
						onclick={() => step(x, 1)}
					>
						<Icon name="plus" size={14} />
					</button>
				</li>
			{/each}
		</ul>
		<p class="hint mt-1" class:text-bad={!!bad}>
			{left > 0
				? t('troops_left', { n: left })
				: left < 0
					? t('troops_over', { n: -left })
					: t(bad ? `x_${bad}` : 'troops_fine', { n: size, least: LEAST })}
		</p>
		{#if value}<button type="button" class="btn small mt-1" onclick={() => (value = undefined)}>
				{t('troops_suggest')}
			</button>{/if}
	{/if}
</fieldset>
