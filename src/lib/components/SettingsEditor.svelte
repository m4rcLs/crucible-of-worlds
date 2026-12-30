<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { directors, harshness } from '#lib/engine/catalog.ts';
	import { settingName, settingValue } from '#lib/content/chronicle.ts';
	import { changedSettings, isSize, costKeys, defaults, houseRules, optionalRules } from '#lib/engine/settings.ts';
	import { t } from '#lib/i18n.ts';
	import Points from './Points.svelte';

	/** Every single value. During the game a change is proposed to everyone instead. */
	let { readonly = false, propose = false }: { readonly?: boolean; propose?: boolean } = $props();
	const lobby = getLobby();
	const set = $derived(lobby.s.settings);
	const base = defaults();
	const get = (o: any, path: string) => path.split('.').reduce((x, k) => x?.[k], o);
	const every: [string, string[]][] = [
		['power', ['power.start', 'power.low', 'power.lowMax', 'power.save']],
		['ages', [0, 1, 2].flatMap((a) => [`ages.min.${a}`, `ages.free.${a}`, `ages.years.${a}`])],
		['turns', ['turns.together', 'turns.gmFirst', 'turns.timer', 'turns.late', 'turns.npc', 'turns.director']],
		['map', ['map.area', 'map.larger', 'map.factor']],
		['extra', Object.keys(base.extra).map((k) => `extra.${k}`)],
		['limits', Object.keys(base.limits).map((k) => `limits.${k}`)],
		['need', Object.keys(base.need).map((k) => `need.${k}`)],
		['battle', Object.keys(base.battle).map((k) => `battle.${k}`)],
		['races', ['races.custom']],
		['rules', [...houseRules, 'citySize', 'avatars', ...optionalRules].map((k) => `rules.${k}`)],
		['durations', Object.keys(base.durations).map((k) => `durations.${k}`)]
	];
	/** On paper the app only needs prices, power and years. */
	const groups = $derived(
		lobby.s.paper
			? every
					.filter(([g]) => g === 'power' || g === 'ages')
					.map(([g, l]): [string, string[]] => [g, l.filter((p) => g === 'power' || p.startsWith('ages.years'))])
					.concat([['rules', ['rules.gods', 'rules.goals']]])
			: every
	);
	const changed = $derived(changedSettings(set).filter((c) => !isSize(c.path)));
	/** Choices from a list have texts of their own. */
	const word = (path: string) => (path === 'turns.npc' ? 'harsh' : 'teller');
	function save(path: string, value: unknown) {
		if (propose) lobby.run({ do: 'propose', subject: { k: 'setting', path, value } });
		else lobby.run({ do: 'setting', path, value });
	}
</script>

{#snippet edit(path: string, label = '')}
	{@const normal = get(base, path)}
	{@const v = get(set, path) ?? normal}
	{@const fixed = readonly || (propose && path === 'turns.together')}
	{#if path === 'map.area'}
		<select
			class="field !w-20"
			disabled={fixed}
			value={v}
			aria-label={label}
			onchange={(e) => save(path, Number(e.currentTarget.value))}
		>
			{#each [1, 3, 7] as n (n)}<option value={n}>{n}</option>{/each}
		</select>
	{:else if path === 'turns.npc' || path === 'turns.director'}
		<select
			class="field !w-auto"
			disabled={fixed}
			value={v}
			aria-label={label}
			title={t(`${word(path)}_${v}_s`)}
			onchange={(e) => save(path, e.currentTarget.value)}
		>
			{#each path === 'turns.npc' ? harshness : directors as x (x)}<option value={x}>
					{t(`${word(path)}_${x}`)}
				</option>{/each}
		</select>
	{:else if typeof v === 'boolean'}
		<input
			type="checkbox"
			class="accent-accent size-5 shrink-0"
			disabled={fixed}
			checked={v}
			aria-label={label}
			onchange={(e) => save(path, e.currentTarget.checked)}
		/>
	{:else}
		<input
			type="number"
			class="field !w-20 text-right tabular-nums"
			class:!border-accent={v !== normal}
			disabled={fixed}
			value={v}
			min="0"
			aria-label={label}
			title={t('rulebook_value', { value: String(normal) })}
			onchange={(e) => e.currentTarget.value !== '' && save(path, Number(e.currentTarget.value))}
		/>
	{/if}
{/snippet}

{#if propose}<p class="hint mb-3">{t('settings_propose')}</p>{/if}
<section class="mb-5">
	<h3 class="mb-1">{t('settings_changed')}</h3>
	{#if changed.length}
		<ul class="flex flex-wrap gap-1.5">
			{#each changed as c (c.path)}<li class="chip">
					{settingName(c.path)}: <strong>{settingValue(c.value, undefined, c.path)}</strong>
					<span class="opacity-70">({settingValue(c.normal, undefined, c.path)})</span>
				</li>{/each}
		</ul>
	{:else}<p class="hint">{t('settings_same')}</p>{/if}
</section>
<details class="border-line border-t py-2" open>
	<summary class="font-serif text-lg font-semibold"><Points n={t('settings_costs')} /></summary>
	<div class="overflow-x-auto">
		<table class="mt-2 w-full">
			<thead>
				<tr class="text-left text-sm">
					<th></th>{#each [0, 1, 2] as a (a)}<th class="px-1 pb-1">{t(`age_${a}`)}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each costKeys as k (k)}
					<tr>
						<th class="pr-3 text-left font-normal">{t(`power_${k}`)}</th>
						{#each [0, 1, 2] as a (a)}<td class="p-1">
								{@render edit(`costs.${k}.${a}`, settingName(`costs.${k}.${a}`))}
							</td>{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</details>
{#each groups as [g, paths] (g)}
	<details class="border-line border-t py-2">
		<summary class="font-serif text-lg font-semibold">
			{#if g === 'power'}<Points n={t('settings_power')} />{:else}{t(`settings_${g}`)}{/if}
		</summary>
		{#if g === 'durations'}<p class="hint mt-1">{t('settings_durations_note')}</p>{/if}
		<ul class="mt-2 space-y-1.5">
			{#each paths as p (p)}
				<li class="flex items-center justify-between gap-4">
					<span>
						{settingName(p)}
						{#if g === 'rules'}<span class="hint block">{t(`rule_${p.split('.')[1]}_s`)}</span>{/if}
					</span>
					{@render edit(p, settingName(p))}
				</li>
			{/each}
		</ul>
	</details>
{/each}
