<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { still } from '#lib/client/motion.ts';
	import Display from '#lib/components/Display.svelte';
	import TipLayer from '#lib/components/TipLayer.svelte';
	import Toasts from '#lib/components/Toasts.svelte';
	import { ui } from '#lib/client/ui.svelte.ts';
	let { children } = $props();
	onMount(() => void (ui.ready = true));
	// One page fades into the next. Browsers that cannot do it simply show the new page.
	onNavigate((to) => {
		if (still() || !document.startViewTransition || to.from?.url.pathname === to.to?.url.pathname) return;
		return new Promise((ready) => {
			ui.turning = true;
			const turn = document.startViewTransition(async () => {
				ready();
				await to.complete.catch(() => {});
			});
			turn.finished.finally(() => (ui.turning = false));
		});
	});
</script>

{@render children()}
{#if ui.display}<Display />{/if}
<TipLayer />
<Toasts />
