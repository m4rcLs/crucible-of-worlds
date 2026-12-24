<script lang="ts">
	import { toasts } from '#lib/client/toast.svelte.ts';
	let box = $state<HTMLElement>();
	$effect(() => {
		if (!box) return;
		if (box.matches(':popover-open')) box.hidePopover();
		if (toasts.list.length) box.showPopover();
	});
</script>

<div bind:this={box} popover="manual" class="toasts" role="status" aria-live="polite">
	{#each toasts.list as x (x.id)}
		<p class="card px-4 py-2.5 {x.bad ? 'text-bad' : 'text-text'}">{x.text}</p>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		inset: auto 0 5.5rem;
		margin: 0 auto;
		width: max-content;
		max-width: min(30rem, calc(100vw - 2rem));
		background: none;
		overflow: visible;
	}
	.toasts:popover-open {
		display: grid;
		gap: 0.5rem;
		justify-items: center;
	}
</style>
