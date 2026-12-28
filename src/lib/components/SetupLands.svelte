<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { climates, terrains } from '#lib/engine/catalog.ts';
	import type { Subject } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import { tile } from '#lib/map/sample.ts';
	const lobby = getLobby();
	const l = $derived(lobby.s.lands);
	const propose = (subject: Subject) => lobby.run({ do: 'propose', subject });
	/** Until it is decided, the field goes on showing what applies now. The proposal stands above. */
	async function begin(e: Event & { currentTarget: HTMLSelectElement }, what: 'terrain' | 'climate') {
		const field = e.currentTarget;
		await propose({ k: 'default', [what]: field.value });
		field.value = l[what];
	}
</script>

<div class="mb-5 flex flex-wrap gap-2">
	<button type="button" class="btn" onclick={() => propose({ k: 'landPreset', preset: 'all' })}>
		{t('lands_all')}
	</button>
	<button type="button" class="btn" onclick={() => propose({ k: 'landPreset', preset: 'real' })}>
		{t('lands_real')}
	</button>
</div>
<div class="mb-6 grid gap-4 sm:grid-cols-2">
	<div>
		<label class="label" for="dt">{t('default_terrain')}</label>
		<select id="dt" class="field" value={l.terrain} onchange={(e) => begin(e, 'terrain')}>
			{#each terrains.filter((x) => l.terrains[x]) as x (x)}<option value={x}>{t(`terrain_${x}`)}</option>{/each}
		</select>
	</div>
	<div>
		<label class="label" for="dc">{t('default_climate')}</label>
		<select id="dc" class="field" value={l.climate} onchange={(e) => begin(e, 'climate')}>
			{#each climates.filter((x) => l.climates[x]) as x (x)}<option value={x}>{t(`climate_${x}`)}</option>{/each}
		</select>
	</div>
	<p class="hint sm:col-span-2">{t('default_note')}</p>
</div>
<h3 class="mb-2">{t('terrains')}</h3>
<div class="mb-6 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
	{#each terrains as x (x)}
		<button
			type="button"
			class="btn !flex-col !gap-0.5 text-center text-sm leading-tight"
			class:opacity-45={!l.terrains[x]}
			class:line-through={!l.terrains[x]}
			aria-pressed={l.terrains[x]}
			disabled={l.terrain === x}
			title={l.terrain === x ? t('x_isDefault') : undefined}
			onclick={() => propose({ k: 'terrain', id: x, on: !l.terrains[x] })}
		>
			<img src={tile(x, prefs.look)} alt="" class="size-14" />{t(`terrain_${x}`)}
		</button>
	{/each}
</div>
<h3 class="mb-2">{t('climates')}</h3>
<div class="flex flex-wrap gap-2">
	{#each climates as x (x)}
		<button
			type="button"
			class="btn small"
			class:line-through={!l.climates[x]}
			aria-pressed={l.climates[x]}
			disabled={l.climate === x}
			onclick={() => propose({ k: 'climate', id: x, on: !l.climates[x] })}
		>
			{t(`climate_${x}`)}
		</button>
	{/each}
</div>
