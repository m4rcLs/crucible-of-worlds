<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Modal from './Modal.svelte';
	/** The picture that was chosen, as large as the screen allows. */
	const lobby = getLobby();
	const src = $derived(ui.picture ? lobby.picture(ui.picture.of) : undefined);
	// Somebody removed it in the meantime.
	$effect(() => {
		if (!src) ui.picture = null;
	});
	$effect(() => () => {
		ui.picture = null;
	});
</script>

{#if ui.picture && src}
	<Modal title={ui.picture.name} fit onclose={() => (ui.picture = null)}>
		<img
			{src}
			alt={t('picture_of', { name: ui.picture.name })}
			class="border-line mx-auto block aspect-square w-[min(100vw-4rem,92dvh-6.5rem,44rem)] rounded-lg border object-cover"
		/>
	</Modal>
{/if}
