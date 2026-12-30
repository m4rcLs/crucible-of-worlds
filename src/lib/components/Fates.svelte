<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { BECAME, relicKinds, type Relic } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';

	/** What has become of everything in the world of a thousand years ago. Before the new one begins, it can be changed. */
	let { edit = false, onplace }: { edit?: boolean; onplace?: (hex: number) => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const things = $derived(Object.values(s.before?.things ?? {}));
	const groups = $derived(relicKinds.map((k) => [k, things.filter((x) => x.t === k)] as const));
	let naming = $state<{ id: string; now: string } | null>(null);
	const sign = (x: Relic) => s.map?.places[x.id]?.hexes[0];
	async function rename(e: SubmitEvent) {
		e.preventDefault();
		if (naming && (await lobby.run({ do: 'relic', ...naming })).ok) naming = null;
	}
</script>

{#each groups as [k, list] (k)}
	{#if list.length}
		<h3 class="mt-5 mb-2">{t(`things_${k}`)}</h3>
		<ul class="space-y-2">
			{#each list as x (x.id)}
				<li class={['well p-2.5', x.fate === 'gone' && 'opacity-70']}>
					<div class="flex flex-wrap items-start gap-x-3 gap-y-2">
						<p class="min-w-48 flex-1 break-words">
							<strong>{x.name}</strong>{#if x.of}<span class="hint">{` · ${x.of}`}</span>{/if}
							<span class="block font-serif">
								{t(x.taken ? `became_${k}_taken` : `became_${k}_${x.fate}_s`, {
									now: x.taken && k === 'race' ? (s.races[x.taken]?.name ?? x.now) : x.now
								})}
							</span>
						</p>
						{#if edit}
							<select
								class="field !w-auto"
								value={x.fate}
								aria-label="{t('old_fate')}: {x.name}"
								onchange={(e) => lobby.run({ do: 'relic', id: x.id, fate: e.currentTarget.value })}
							>
								{#each BECAME[k] as f (f)}<option value={f}>{t(`became_${k}_${f}`)}</option>{/each}
							</select>
						{/if}
						<div class="flex gap-1">
							{#if edit}
								<button
									type="button"
									class="btn icon small ghost"
									aria-label="{t('old_reroll')}: {x.name}"
									title={t('old_reroll')}
									onclick={() => lobby.run({ do: 'relic', id: x.id, roll: true })}
								>
									<Icon name="dice" size={16} />
								</button>
								<button
									type="button"
									class="btn icon small ghost"
									aria-label="{t('rename')}: {x.name}"
									title={t('rename')}
									aria-expanded={naming?.id === x.id}
									onclick={() => (naming = naming?.id === x.id ? null : { id: x.id, now: x.now })}
								>
									<Icon name="pen" size={16} />
								</button>
							{/if}
							{#if onplace && sign(x) !== undefined}<button
									type="button"
									class="btn icon small ghost"
									aria-label="{t('show_place')}: {x.now}"
									title={t('show_place')}
									onclick={() => onplace(sign(x)!)}
								>
									<Icon name="place" size={16} />
								</button>{/if}
						</div>
					</div>
					{#if naming?.id === x.id}
						<form class="mt-2 flex gap-2" onsubmit={rename}>
							<input
								class="field"
								bind:value={naming.now}
								maxlength="60"
								required
								autocomplete="off"
								aria-label="{t('old_now')}: {x.name}"
							/>
							<button class="btn main">{t('save')}</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/each}
