<script lang="ts">
	import { untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	/** Sets the power of somebody right, if the table counts differently. */
	let { seat, onclose }: { seat: string; onclose: () => void } = $props();
	const lobby = getLobby();
	const id = $props.id();
	const p = $derived(lobby.s.seats[seat]);
	let open = $state(true);
	let to = $state<number | null>(untrack(() => lobby.s.seats[seat].power));
	async function save(e: SubmitEvent) {
		e.preventDefault();
		if ((await lobby.run({ do: 'power', seat, to })).ok) open = false;
	}
</script>

<Modal bind:open title={t('paper_power')} {onclose}>
	<form onsubmit={save}>
		<p class="mb-3 flex items-center gap-2 text-xl"><Badge seat={p} size={30} />{p.name}</p>
		<label class="label" for={id}>{t('points')}</label>
		<div class="flex gap-2">
			<button type="button" class="btn icon" aria-label={t('paper_less')} onclick={() => (to = (to ?? 0) - 1)}>
				<Icon name="minus" />
			</button>
			<input {id} type="number" class="field !w-28 text-center text-xl" bind:value={to} min="-999" max="999" required />
			<button type="button" class="btn icon" aria-label={t('paper_more')} onclick={() => (to = (to ?? 0) + 1)}>
				<Icon name="plus" />
			</button>
			<button class="btn main" disabled={lobby.busy || to === null}>{t('save')}</button>
		</div>
		<p class="hint mt-2">{t('paper_power_note')}</p>
	</form>
</Modal>
