<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { api, Lobby, setLobby } from '#lib/client/lobby.svelte.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import Glossary from '#lib/components/Glossary.svelte';
	import JoinCard from '#lib/components/JoinCard.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PictureView from '#lib/components/PictureView.svelte';
	import { t } from '#lib/i18n.ts';
	let { data, children } = $props();
	// svelte-ignore state_referenced_locally
	const lobby = data.view ? new Lobby(data.id, data.view) : null;
	if (lobby) setLobby(lobby);

	onMount(() => {
		// The private link carries its key after "#", so that it never reaches a log file.
		const key = location.hash.startsWith('#k=') ? location.hash.slice(3) : '';
		if (key) {
			history.replaceState(history.state, '', location.pathname);
			api(`/api/l/${data.id}/rejoin`, 'POST', { token: key })
				.then(() => location.reload())
				.catch(() => toast(t('rejoin_failed'), true));
			return;
		}
		lobby?.connect();
		// A phone may have slept through many changes.
		const wake = () => document.visibilityState === 'visible' && lobby && !lobby.online && lobby.reload();
		document.addEventListener('visibilitychange', wake);
		return () => {
			document.removeEventListener('visibilitychange', wake);
			lobby?.close();
		};
	});
	$effect(() => {
		if (!lobby?.gone) return;
		untrack(() => {
			prefs.forget(data.id);
			toast(t('world_gone'), true);
			goto('/');
		});
	});
	// Removed players see the invitation again.
	$effect(() => {
		if (lobby?.me && lobby.s.seats[lobby.me]?.removed) untrack(() => refreshAll().then(() => location.reload()));
	});
	let open = $derived(ui.glossary !== null);
</script>

<svelte:head>
	<title>{(lobby?.mine ? '● ' : '') + (lobby?.s.name ?? data.invite?.name ?? '')} · {t('app_name')}</title><meta
		name="robots"
		content="noindex"
	/>
</svelte:head>

{#if lobby}
	{@render children()}
	<PictureView />
	{#if ui.glossary !== null}
		<Modal bind:open title={t('glossary')} wide onclose={() => (ui.glossary = null)}>
			<Glossary focus={ui.glossary} costs={lobby.s.settings.costs} />
		</Modal>
	{/if}
{:else if data.invite}
	<JoinCard id={data.id} invite={data.invite} />
{/if}
