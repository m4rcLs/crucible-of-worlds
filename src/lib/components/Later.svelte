<script lang="ts">
	import { onMount } from 'svelte';
	import { api, getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';

	/** The way from a world into the one that follows a thousand years later. */
	const lobby = getLobby();
	let list = $state<{ id: string; name: string }[]>([]);
	onMount(async () => {
		list = (await api(`/api/l/${lobby.id}/past`).catch(() => null))?.younger ?? [];
	});
</script>

<section>
	<h3 class="mb-1">{t('old')}</h3>
	<p class="hint mb-2">{t('later_note')}</p>
	<div class="flex flex-wrap gap-2">
		<a class="btn small" href="/?after={lobby.id}" data-sveltekit-reload>
			<Icon name="history" size={16} />{t('later_start')}
		</a>
		{#each list as w (w.id)}<a class="btn small" href="/l/{w.id}/world" data-sveltekit-reload>
				<Icon name="book" size={16} />{t('later_open', { name: w.name })}
			</a>{/each}
	</div>
</section>
