<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import PaletteLists from './PaletteLists.svelte';

	const lobby = getLobby();
	const s = $derived(lobby.s);
	const p = $derived(s.palette);
	const turn = $derived(p.done ? null : p.order[p.turn]);
	const mine = $derived(turn === lobby.me);
	const most = $derived(s.settings.limits.palette ?? 0);
	const given = $derived(p.entries.filter((e) => e.by === lobby.me).length);
	let text = $state('');
	let list = $state<'yes' | 'no'>('yes');
	async function add(e: Event) {
		e.preventDefault();
		const command = p.done
			? { do: 'propose', subject: { k: 'paletteAdd', list, text } }
			: { do: 'palette', list, text };
		if ((await lobby.run(command)).ok) text = '';
	}
</script>

{#if !p.done}
	<div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
		{#if lobby.isLead}
			<label class="flex items-center gap-2">
				{t('set_limits_palette')}
				<select
					class="field !w-auto"
					value={most}
					onchange={(e) => lobby.run({ do: 'setting', path: 'limits.palette', value: Number(e.currentTarget.value) })}
				>
					{#each [...new Set([1, 2, 3, 4, 5, 8, most])].filter(Boolean).sort((a, b) => a - b) as n (n)}<option
							value={n}
						>
							{n}
						</option>{/each}
					<option value={0}>{t('palette_free')}</option>
				</select>
			</label>
		{/if}
		{#if most}<p class="hint tabular-nums">{t('palette_given', { n: given, max: most })}</p>{/if}
	</div>
{/if}
{#if turn}
	<p class="card mb-4 flex items-center gap-3 p-3" role="status">
		<Badge seat={s.seats[turn]} />
		<span class="flex-1">
			{mine ? t(p.last ? 'palette_last' : 'palette_yours') : t('palette_turn', { name: s.seats[turn].name })}
		</span>
		{#if !mine && lobby.isLead}<button
				type="button"
				class="btn small"
				onclick={() => lobby.run({ do: 'palette', skip: true })}
			>
				{t('skip')}
			</button>{/if}
	</p>
{:else}
	<p class="card mb-4 p-3" role="status">{t('palette_done')}</p>
{/if}
{#if mine || p.done}
	<form class="mb-5" onsubmit={add}>
		<div class="mb-2 flex gap-2">
			<button type="button" class="btn small" aria-pressed={list === 'yes'} onclick={() => (list = 'yes')}>
				<Icon name="plus" size={16} />{t('palette_yes')}
			</button>
			<button type="button" class="btn small" aria-pressed={list === 'no'} onclick={() => (list = 'no')}>
				<Icon name="close" size={16} />{t('palette_no')}
			</button>
		</div>
		<div class="flex gap-2">
			<input
				class="field"
				bind:value={text}
				maxlength="200"
				placeholder={t(list === 'yes' ? 'palette_yes_eg' : 'palette_no_eg')}
				aria-label={t('palette_entry')}
			/>
			<button class="btn main" disabled={!text.trim()}>{t(p.done ? 'propose' : 'add')}</button>
		</div>
		{#if mine}<button type="button" class="btn small mt-2" onclick={() => lobby.run({ do: 'palette', pass: true })}>
				{t('palette_pass')}
			</button> <span class="hint">{t('palette_pass_note')}</span>{/if}
	</form>
{/if}
<PaletteLists edit={p.done} />
