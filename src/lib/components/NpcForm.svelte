<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { tempers } from '#lib/engine/catalog.ts';
	import { t } from '#lib/i18n.ts';
	import { suggest } from '#lib/names/index.ts';
	import Icon from './Icon.svelte';

	/** Adds an NPC god, or gives it the place of a player who has left. */
	let { seat, ondone }: { seat?: string; ondone: () => void } = $props();
	const lobby = getLobby();
	const id = $props.id();
	const s = $derived(lobby.s);
	const idea = () =>
		suggest(
			{ kind: 'person', style: s.settings.names.style, lang: s.lang, used: Object.values(s.seats).map((p) => p.name) },
			1
		)[0]?.slice(0, 30) ?? '';
	let name = $state(idea());
	let temper = $state('');
	async function add() {
		// By the time of the answer the form may be gone, so it must not read anything of the world after this.
		const done = ondone;
		if ((await lobby.run({ do: 'npc', name, temper: temper || undefined, seat })).ok) done();
	}
</script>

<div class="well space-y-3 p-3">
	{#if seat}<p class="hint">{t('npc_hand_note', { name: s.seats[seat]?.name ?? '' })}</p>{/if}
	<div>
		<label class="label" for="{id}n">{t('npc_name')}</label>
		<div class="flex gap-2">
			<input id="{id}n" class="field" bind:value={name} maxlength="30" autocomplete="off" />
			<button
				type="button"
				class="btn icon shrink-0"
				aria-label={t('names_new')}
				title={t('names_new')}
				onclick={() => (name = idea())}
			>
				<Icon name="refresh" />
			</button>
		</div>
	</div>
	<div>
		<label class="label" for="{id}t">{t('npc_temper')}</label>
		<select id="{id}t" class="field" bind:value={temper} aria-describedby="{id}s">
			<option value="">{t('temper_random')}</option>
			{#each tempers as x (x)}<option value={x}>{t(`temper_${x}`)}</option>{/each}
		</select>
		<p id="{id}s" class="hint mt-1">{t(`temper_${temper || 'random'}_s`)}</p>
	</div>
	<button type="button" class="btn main" disabled={!name.trim() || lobby.busy} onclick={add}>
		{t(seat ? 'npc_hand' : 'npc_add')}
	</button>
	{#if s.phase === 'playing' && !(seat && s.seats[seat]?.inGame)}<p class="hint">{t('npc_late')}</p>{/if}
</div>
