<script lang="ts">
	import { onMount } from 'svelte';
	import AlignBars from '#lib/components/AlignBars.svelte';
	import Columns from '#lib/components/Columns.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import ShareBars, { type Row } from '#lib/components/ShareBars.svelte';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { settingName } from '#lib/content/chronicle.ts';
	import { goalName, godName } from '#lib/content/house.ts';
	import { number, percent } from '#lib/content/numbers.ts';
	import type { Terrain } from '#lib/engine/catalog.ts';
	import { recordKeys, steps, sums } from '#lib/engine/tally.ts';
	import { t } from '#lib/i18n.ts';
	import { tile } from '#lib/map/sample.ts';

	let { data } = $props();
	const n = $derived(data.numbers);
	const g = $derived(n.groups);
	// The pictures are drawn by the browser.
	let drawn = $state(false);
	onMount(() => (drawn = true));

	type Counts = Partial<Record<string, number>>;
	const total = (x: Counts) => Object.values(x).reduce<number>((a, b) => a + (b ?? 0), 0);
	const rows = (x: Counts, label: (k: string) => string): Row[] =>
		Object.entries(x)
			.map(([k, v]) => ({ label: label(k), n: v ?? 0 }))
			.filter((r) => r.n > 0)
			.sort((a, b) => b.n - a.n);
	/** In a fixed order instead of by size. */
	const listed = (x: Counts, keys: string[], label: (k: string) => string): Row[] =>
		keys.map((k) => ({ label: label(k), n: x[k] ?? 0 }));

	const range = (from: readonly number[], under = false) =>
		from.map((a, i) => {
			const next = from[i + 1];
			if (next === undefined) return `${number(a)}+`;
			if (under && i === 0) return t('numbers_under', { to: number(next) });
			return next - 1 === a ? number(a) : `${number(a)}–${number(next - 1)}`;
		});
	const worlds = (label: string, x: number) => `${label}: ${t('numbers_worlds_n', { n: x })}`;
	const terrain = $derived(
		Object.entries(g.terrain)
			.sort((a, b) => b[1] - a[1])
			.map(([k, v]) => ({
				label: t(`terrain_${k}`),
				n: v,
				pic: drawn ? tile(k as Terrain, prefs.look) : ''
			}))
	);
	const ages = $derived([g.power0, g.power1, g.power2]);
	const gods = $derived(
		Object.entries(g.god)
			.map(([k, v]) => {
				const [age, god] = k.split('_').map(Number);
				return { label: godName(age, god), n: (v ?? 0) / (g.godPlayed[k] || 1) };
			})
			.filter((r) => r.n > 0)
			.sort((a, b) => b.n - a.n)
			.slice(0, 5)
	);
	const goals = $derived(rows(g.goal, (k) => goalName(Number(k[0]), k.slice(2))).slice(0, 5));
	const settings = $derived(rows(g.setting, (k) => settingName(k)).slice(0, 8));
	const rolls = $derived(total(g.dice));
	const sides = Array.from({ length: 11 }, (_, i) => i + 2);
	const fair = sides.map((x) => (6 - Math.abs(7 - x)) / 36);
	const records = $derived(recordKeys.filter((k) => n.records[k] > 0));
</script>

{#snippet figure(value: number, label: string)}
	<div>
		<dt class="hint">{label}</dt>
		<dd class="text-2xl font-semibold">{number(value)}</dd>
	</div>
{/snippet}

<svelte:head>
	<title>{t('numbers_title')} · {t('app_name')}</title>
	<meta name="description" content={t('numbers_intro')} />
</svelte:head>
<main class="appear mx-auto max-w-5xl px-4 pt-6 pb-16">
	<p><a class="btn small" href="/"><Icon name="left" size={16} />{t('app_name')}</a></p>
	<h1 class="mt-6 mb-2">{t('numbers_title')}</h1>
	<p class="max-w-prose">{t('numbers_intro')}</p>

	{#if !n.sums.worlds}
		<p class="card mt-8 p-6">{t('numbers_none')}</p>
	{:else}
		<section class="card mt-6 p-5 sm:p-7" aria-labelledby="ever">
			<h2 id="ever">{t('numbers_ever')}</h2>
			<p class="my-4">
				<strong class="block text-5xl leading-tight font-semibold break-words sm:text-6xl">
					{number(n.sums.years)}
				</strong>
				<span class="text-lg">{t('numbers_sum_years')}</span>
			</p>
			<dl class="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
				{#each sums.filter((k) => k !== 'years') as k (k)}{@render figure(n.sums[k], t(`numbers_sum_${k}`))}{/each}
			</dl>
			<p class="hint mt-5">{t('numbers_ever_note')}</p>
		</section>
	{/if}

	{#if n.worlds}
		<h2 class="mt-10">{t('numbers_now')}</h2>
		<p class="hint mb-4">{t('numbers_now_note')}</p>
		<dl class="mb-6 flex flex-wrap gap-x-10 gap-y-4">
			{@render figure(n.worlds, t('numbers_exist'))}
			{@render figure(n.week, t('numbers_week'))}
			{@render figure(n.month, t('numbers_month'))}
		</dl>
		<div class="grid gap-5 md:grid-cols-2">
			<section class="card p-5">
				<h3 class="mb-3">{t('numbers_reach')}</h3>
				<ShareBars
					of={n.worlds}
					full
					rows={n.reach.map((x, i) => ({ label: i < 3 ? t(`age_${i}`) : t('numbers_reach_end'), n: x }))}
				/>
			</section>
			<section class="card p-5">
				<h3>{t('numbers_players')}</h3>
				<Columns labels={range(steps.players)} values={n.spread.players} says={worlds} />
			</section>
			<section class="card p-5">
				<h3>{t('numbers_rounds')}</h3>
				<Columns labels={range(steps.rounds)} values={n.spread.rounds} says={worlds} />
			</section>
			<section class="card p-5">
				<h3>{t('numbers_years')}</h3>
				<Columns labels={range(steps.years, true)} values={n.spread.years} says={worlds} />
			</section>
			{#if n.reach[3]}
				<section class="card p-5 md:col-span-2">
					<h3>{t('numbers_pace')}</h3>
					<Columns labels={steps.pace.map((_, i) => t(`numbers_pace_${i}`))} values={n.spread.pace} says={worlds} />
				</section>
			{/if}
		</div>

		<h2 class="mt-10 mb-4">{t('numbers_land')}</h2>
		<div class="grid gap-5 md:grid-cols-2">
			<section class="card p-5 md:col-span-2">
				<h3>{t('numbers_terrain')}</h3>
				<p class="hint mb-3">{t('numbers_share')}</p>
				<ShareBars rows={terrain} of={total(g.terrain)} top={12} wide />
			</section>
			<section class="card p-5">
				<h3>{t('numbers_climate')}</h3>
				<p class="hint mb-3">{t('numbers_share')}</p>
				<ShareBars rows={rows(g.climate, (k) => t(`climate_${k}`))} of={total(g.climate)} />
			</section>
			<section class="card p-5">
				<h3 class="mb-3">{t('numbers_align')}</h3>
				<AlignBars
					rows={[
						{ label: t('numbers_align_land'), n: g.alignLand },
						{ label: t('numbers_align_race'), n: g.alignRace },
						{ label: t('numbers_align_city'), n: g.alignCity },
						{ label: t('numbers_align_avatar'), n: g.alignAvatar }
					]}
				/>
			</section>
		</div>

		{#if total(g.kind)}
			<h2 class="mt-10 mb-4">{t('numbers_peoples')}</h2>
			<div class="grid gap-5 md:grid-cols-2">
				<section class="card p-5">
					<h3 class="mb-3">{t('numbers_kinds')}</h3>
					<ShareBars rows={rows(g.kind, (k) => t(`kind_${k}`))} of={total(g.kind)} top={8} />
					{#if g.race.sub}<p class="hint mt-3">
							{t('numbers_sub', { share: percent(g.race.sub / total(g.race)) })}
						</p>{/if}
				</section>
				<div class="space-y-5">
					{#if total(g.city)}
						<section class="card p-5">
							<h3 class="mb-3">{t('numbers_cities')}</h3>
							<ShareBars
								rows={listed(g.city, ['4', '3', '2', '1', '0'], (k) => t(`size_${k}`)).filter((r) => r.n)}
								of={total(g.city)}
							/>
						</section>
					{/if}
					{#if total(g.relation)}
						<section class="card p-5">
							<h3 class="mb-3">{t('numbers_relations')}</h3>
							<ShareBars rows={listed(g.relation, ['war', 'alliance'], (k) => t(`numbers_relation_${k}`))} />
						</section>
					{/if}
				</div>
			</div>
		{/if}

		{#if total(g.avatar)}
			<h2 class="mt-10 mb-4">{t('numbers_avatars')}</h2>
			<div class="grid gap-5 md:grid-cols-3">
				<section class="card p-5">
					<h3 class="mb-3">{t('numbers_fate')}</h3>
					<ShareBars
						rows={listed(g.avatar, ['alive', 'returned', 'fallen'], (k) => t(`numbers_fate_${k}`))}
						of={total(g.avatar)}
						full
					/>
				</section>
				<section class="card p-5">
					<h3 class="mb-3">{t('numbers_forms')}</h3>
					<ShareBars rows={rows(g.form, (k) => t(`form_${k}`))} of={total(g.form)} top={5} />
				</section>
				<section class="card p-5">
					<h3 class="mb-3">{t('numbers_callings')}</h3>
					<ShareBars rows={rows(g.calling, (k) => t(`calling_${k}`))} of={total(g.calling)} />
				</section>
			</div>
		{/if}

		{#if ages.some(total) || total(g.battle)}
			<h2 class="mt-10 mb-4">{t('numbers_power')}</h2>
			<div class="grid gap-5 md:grid-cols-3">
				{#each ages as x, i (i)}{#if total(x)}
						<section class="card p-5">
							<h3>{t(`age_${i}`)}</h3>
							<p class="hint mb-3">{t('numbers_power_share')}</p>
							<ShareBars rows={rows(x, (k) => t(`power_${k}`))} of={total(x)} top={5} />
						</section>
					{/if}{/each}
				{#if total(g.battle)}
					<section class="card p-5">
						<h3 class="mb-3">{t('numbers_battles')}</h3>
						<ShareBars rows={listed(g.battle, ['a', 'd'], (k) => t(`numbers_battle_${k}`))} of={total(g.battle)} full />
					</section>
				{/if}
			</div>
		{/if}

		{#if total(g.rule) || settings.length || gods.length || goals.length}
			<h2 class="mt-10 mb-4">{t('numbers_rules')}</h2>
			<div class="grid items-start gap-5 md:grid-cols-2">
				{#if total(g.rule)}
					<section class="card p-5">
						<h3>{t('numbers_rules_on')}</h3>
						<p class="hint mb-3">{t('numbers_rules_share')}</p>
						<ShareBars rows={rows(g.rule, (k) => t(`rule_${k}`))} top={8} of={n.worlds} full />
					</section>
				{/if}
				<div class="space-y-5">
					{#if settings.length}
						<section class="card p-5">
							<h3>{t('numbers_settings')}</h3>
							<p class="hint mb-3">{t('numbers_rules_share')}</p>
							<ShareBars rows={settings} of={n.worlds} full />
						</section>
					{/if}
					{#if gods.length}
						<section class="card p-5">
							<h3>{t('numbers_gods')}</h3>
							<p class="hint mb-3">{t('numbers_gods_note')}</p>
							<ShareBars rows={gods} />
						</section>
					{/if}
					{#if goals.length}
						<section class="card p-5">
							<h3 class="mb-3">{t('numbers_goals')}</h3>
							<ShareBars rows={goals} />
						</section>
					{/if}
				</div>
			</div>
		{/if}

		<h2 class="mt-10 mb-4">{t('numbers_records')}</h2>
		<div class="grid gap-5 md:grid-cols-2">
			<section class="card p-5">
				<dl class="grid grid-cols-2 gap-x-6 gap-y-4">
					{#each records as k (k)}{@render figure(n.records[k], t(`numbers_record_${k}`))}{/each}
				</dl>
			</section>
			{#if rolls}
				<section class="card p-5">
					<h3>{t('numbers_dice')}</h3>
					<p class="hint">{t('numbers_dice_note', { n: number(rolls) })}</p>
					<Columns
						labels={sides.map(String)}
						values={sides.map((x) => g.dice[x] ?? 0)}
						{fair}
						says={(label, x, i) =>
							`${label} – ${t('numbers_rolled')}: ${percent(x / rolls)}, ${t('numbers_dice_fair')}: ${percent(fair[i])}`}
					/>
				</section>
			{/if}
		</div>
	{/if}

	<section class="mt-10 max-w-prose">
		<h2>{t('numbers_how')}</h2>
		<p class="mt-1">{t('numbers_how_text')}</p>
	</section>
</main>
<Footer />
