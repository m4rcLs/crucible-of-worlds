<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { getMapView } from '#lib/client/map.ts';
	import { readJson } from '#lib/client/files.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { weathers, type GenSettings } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Fates from './Fates.svelte';
	import Icon from './Icon.svelte';
	const lobby = getLobby();
	const view = getMapView();
	const g = $derived(lobby.s.gen);
	const off = $derived(!lobby.isLead);
	const save = (x: Partial<GenSettings>) => lobby.run({ do: 'gen', ...x });
	const sliders = [
		['land', 5, 95],
		['rough', 0, 100],
		['mixed', 0, 100],
		['mountains', 0, 40],
		['rivers', 0, 20]
	] as const;
	let file = $state<HTMLInputElement>();
	async function load() {
		const x = await readJson(file);
		const map = x?.map ?? x?.state?.map;
		if (!map) return toast(t('x_file'), true);
		lobby.run({ do: 'importMap', map });
	}
</script>

{#if off}<p class="hint mb-3">{t('map_lead_only')}</p>{/if}
{#if lobby.s.before}
	<h3 class="mb-2">{t('old_land')}</h3>
	<div class="mb-2 flex flex-wrap gap-2">
		{#each weathers as x (x)}<button
				type="button"
				class="btn"
				disabled={off}
				aria-pressed={lobby.s.before.wear === x}
				onclick={() => lobby.run({ do: 'weather', wear: x })}
			>
				{t(`old_land_${x}`)}
			</button>{/each}
	</div>
	<p class="hint mb-3">{t('old_land_note')}</p>
	<div class="flex flex-wrap gap-2">
		<button
			type="button"
			class="btn"
			disabled={off || lobby.s.before.wear === 'none'}
			onclick={() => lobby.run({ do: 'weather', roll: true })}
		>
			<Icon name="dice" />{t('old_land_roll')}
		</button>
		<button
			type="button"
			class="btn"
			disabled={off}
			onclick={() => confirm(t('old_roll_ask')) && lobby.run({ do: 'relic' })}
		>
			<Icon name="dice" />{t('old_roll')}
		</button>
	</div>
	<Fates edit={!off} onplace={(h) => view()?.centre(h, true)} />
	<div class="border-line mt-6 border-t pt-4">
		<button type="button" class="btn small" disabled={off} onclick={() => lobby.run({ do: 'before', off: true })}>
			<Icon name="close" size={16} />{t('old_off')}
		</button>
	</div>
{:else if lobby.s.imported}
	<p class="card mb-4 p-3">{t('map_imported')}</p>
	<button type="button" class="btn" disabled={off} onclick={() => save({})}>{t('map_generator')}</button>
{:else}
	<h3 class="mb-2">{t('template')}</h3>
	<div class="mb-5 flex flex-wrap gap-2">
		{#each ['random', 'one', 'two', 'islands', 'inland', 'blank'] as const as x (x)}
			<button
				type="button"
				class="btn"
				disabled={off}
				aria-pressed={g.template === x}
				onclick={() => save({ template: x })}
			>
				{t(`template_${x}`)}
			</button>
		{/each}
	</div>
	{#if g.template !== 'blank'}
		<button
			type="button"
			class="btn main mb-5"
			disabled={off}
			onclick={() => save({ seed: Math.floor(Math.random() * 4294967295) })}
		>
			<Icon name="dice" />{t('map_reroll')}
		</button>
		{#each sliders as [k, min, max] (k)}
			<label class="mb-4 block">
				<span class="label">{t(`gen_${k}`)}: {g[k] ?? 0}{k === 'rivers' ? '' : ' %'}</span>
				<input
					type="range"
					class="accent-accent w-full"
					{min}
					{max}
					disabled={off}
					value={g[k] ?? 0}
					onchange={(e) => save({ [k]: Number(e.currentTarget.value) })}
				/>
				{#if k === 'mixed'}<span class="hint block">{t('gen_mixed_note')}</span>{/if}
			</label>
		{/each}
		<label class="label" for="seed">{t('seed')}</label>
		<input
			id="seed"
			type="number"
			class="field !w-48"
			disabled={off}
			value={g.seed}
			min="0"
			max="4294967295"
			onchange={(e) => save({ seed: Number(e.currentTarget.value) })}
		/>
		<p class="hint mt-1">{t('seed_note')}</p>
	{/if}
{/if}
{#if !lobby.s.before}<div class="border-line mt-6 border-t pt-4">
		<h3>{t('map_import')}</h3>
		<p class="hint mb-2">{t('map_import_note')}</p>
		<button type="button" class="btn" disabled={off} onclick={() => file?.click()}>{t('file_choose')}</button>
		<input bind:this={file} type="file" accept="application/json,.json" class="hidden" onchange={load} />
	</div>{/if}
