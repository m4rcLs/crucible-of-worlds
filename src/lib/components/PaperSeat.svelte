<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	/** Adds somebody who plays at the shared screen, without a device. */
	const lobby = getLobby();
	const id = $props.id();
	let name = $state('');
	async function add(e: SubmitEvent) {
		e.preventDefault();
		if ((await lobby.run({ do: 'player', name })).ok) name = '';
	}
</script>

<form onsubmit={add}>
	<label class="label" for={id}>{t('paper_player')}</label>
	<div class="flex gap-2">
		<input {id} class="field" bind:value={name} maxlength="30" autocomplete="off" required />
		<button class="btn shrink-0" disabled={lobby.busy || !name.trim()}><Icon name="plus" size={16} />{t('add')}</button>
	</div>
</form>
