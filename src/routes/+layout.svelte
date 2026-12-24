<script lang="ts">
	import '../app.css';
	import Display from '#lib/components/Display.svelte';
	import TipLayer from '#lib/components/TipLayer.svelte';
	import Toasts from '#lib/components/Toasts.svelte';
	import { ui } from '#lib/client/ui.svelte.ts';
	let { children } = $props();
</script>

{@render children()}
{#if ui.display}<Display />{/if}
<TipLayer />
<Toasts />
