<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import Companion from '#lib/components/Companion.svelte';
	import Game from '#lib/components/Game.svelte';
	import Setup from '#lib/components/Setup.svelte';
	import JoinCard from '#lib/components/JoinCard.svelte';
	let { data } = $props();
	const lobby = getLobby();
	const setup = $derived(!['playing', 'finished'].includes(lobby.s.phase));
</script>

{#if !lobby.me}<JoinCard id={data.id} invite={data.invite} viewer />{:else if lobby.s.paper}<Companion
	/>{:else if setup}<Setup />{:else}<Game />{/if}
