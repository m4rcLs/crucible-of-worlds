<script lang="ts">
	import { untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { renames } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import type { LogEntry } from '#lib/shared.ts';
	import Icon from './Icon.svelte';
	/** Corrects an entry of a companion world, or takes it out. */
	let { of, ondone }: { of: LogEntry; ondone: () => void } = $props();
	const lobby = getLobby();
	const e = untrack(() => of);
	const said = e.type === 'told';
	let who = $state(e.seat);
	let paid = $state<number | null>(e.data.paid ?? 0);
	let name = $state<string>((said ? e.data.text : e.data.name) ?? '');
	let where = $state<string>(e.data.where ?? '');
	async function save(event: SubmitEvent) {
		event.preventDefault();
		const all = { who: e.seat ? who : undefined, paid: paid ?? undefined, where };
		if ((await lobby.run({ do: 'fix', seq: e.seq, ...all, ...(said || renames(e) ? { name } : {}) })).ok) ondone();
	}
	async function remove() {
		if (confirm(t('paper_fix_ask')) && (await lobby.run({ do: 'fix', seq: e.seq, remove: true })).ok) ondone();
	}
</script>

<form class="space-y-2" onsubmit={save}>
	<h4 class="label">{t('paper_fix')}</h4>
	{#if said || renames(e)}<label class="block">
			<span class="label">{t(said ? 'paper_what' : 'name')}</span>
			<input class="field" bind:value={name} maxlength={said ? 300 : 60} autocomplete="off" />
		</label>{/if}
	{#if e.seat}
		<div class="flex flex-wrap gap-3">
			<label class="block">
				<span class="label">{t('player')}</span>
				<select class="field !w-auto" bind:value={who}>
					{#each Object.values(lobby.s.seats).filter((p) => !p.removed || p.id === e.seat) as p (p.id)}<option
							value={p.id}
						>
							{p.name}
						</option>{/each}
				</select>
			</label>
			<label class="block">
				<span class="label">{t('cost')}</span>
				<input type="number" class="field !w-24" min="0" max="999" bind:value={paid} />
			</label>
		</div>
	{/if}
	<label class="block">
		<span class="label">{t('place')}</span>
		<input class="field" bind:value={where} maxlength="120" />
	</label>
	<div class="flex flex-wrap gap-2">
		<button class="btn small" disabled={lobby.busy}><Icon name="check" size={16} />{t('paper_fix_save')}</button>
		<button type="button" class="btn small bad" disabled={lobby.busy} onclick={remove}>
			<Icon name="trash" size={16} />{t('paper_fix_remove')}
		</button>
	</div>
</form>
