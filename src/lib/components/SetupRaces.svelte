<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { kinds, presets } from '#lib/engine/catalog.ts';
	import type { Subject } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	const lobby = getLobby();
	const r = $derived(lobby.s.raceList);
	const propose = (subject: Subject) => lobby.run({ do: 'propose', subject });
</script>

<h3 class="mb-2">{t('races_presets')}</h3>
<div class="mb-6 grid gap-2 sm:grid-cols-2">
	{#each presets as p (p)}
		<button
			type="button"
			class="btn !block text-left"
			aria-pressed={r.preset === p}
			onclick={() => propose({ k: 'preset', preset: p })}
		>
			{t(`preset_${p}`)}<span class="hint block font-normal">{t(`preset_${p}_s`)}</span>
		</button>
	{/each}
</div>
{#if r.any}
	<p>{t('races_any')}</p>
{:else}
	<h3>{t('races_each')}</h3>
	<p class="hint mb-2">{t('races_extra_note', { n: lobby.s.settings.extra.markup })}</p>
	<ul>
		{#each kinds as k (k)}
			<li class="border-line flex flex-wrap items-center justify-between gap-2 border-t py-1.5">
				<span>{t(`kind_${k}`)}</span>
				<span class="flex gap-1" role="group" aria-label={t(`kind_${k}`)}>
					{#each ['ok', 'extra', 'no'] as const as st (st)}
						<button
							type="button"
							class="chip"
							aria-pressed={r.kinds[k] === st}
							onclick={() => r.kinds[k] !== st && propose({ k: 'kind', kind: k, state: st })}
						>
							{t(`state_${st}`)}
						</button>
					{/each}
				</span>
			</li>
		{/each}
	</ul>
{/if}
<label class="mt-4 flex items-start gap-2.5">
	<input
		type="checkbox"
		class="accent-accent mt-1 size-5"
		disabled={!lobby.isLead}
		checked={lobby.s.settings.races.custom}
		onchange={(e) => lobby.run({ do: 'setting', path: 'races.custom', value: e.currentTarget.checked })}
	/>
	<span>
		{t('set_races_custom')}<span class="hint block">
			{t('races_custom_note', { n: lobby.s.settings.extra.markup })}
		</span>
	</span>
</label>
