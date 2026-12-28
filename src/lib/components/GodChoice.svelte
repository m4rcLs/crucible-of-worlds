<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { godName } from '#lib/content/house.ts';
	import { t } from '#lib/i18n.ts';
	import GodCard from './GodCard.svelte';
	import Modal from './Modal.svelte';
	/** Two gods drawn, one to keep. Only this player's browser knows them. */
	let { onclose }: { onclose: () => void } = $props();
	const lobby = getLobby();
	const age = lobby.s.gods!.age;
	const gods = lobby.own!.gods;
	let open = $state(true);
	async function keep(n: number) {
		if ((await lobby.run({ do: 'keepGod', n })).ok) open = false;
	}
</script>

<Modal patient bind:open title={t('god_choose')} wide {onclose}>
	<p class="mb-4">{t('god_choose_text')}</p>
	<div class="grid gap-4 sm:grid-cols-2">
		{#each gods as god, i (god)}
			<section class="card lift rise flex flex-col p-4" style:--i={i * 2 + 1}>
				<div class="flex-1"><GodCard {age} {god} /></div>
				<button type="button" class="btn main mt-4 w-full" disabled={lobby.busy} onclick={() => keep(i)}>
					{t('god_keep', { name: godName(age, god) })}
				</button>
			</section>
		{/each}
	</div>
	<p class="hint mt-4">{t('god_choose_until')}</p>
</Modal>
