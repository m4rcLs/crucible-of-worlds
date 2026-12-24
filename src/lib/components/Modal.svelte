<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	let {
		open = $bindable(true),
		title,
		wide = false,
		onclose,
		children,
		footer
	}: {
		open?: boolean;
		title: string;
		wide?: boolean;
		onclose?: () => void;
		children: Snippet;
		footer?: Snippet;
	} = $props();
	let box = $state<HTMLDialogElement>();
	const id = $props.id();
	$effect(() => {
		if (!box) return;
		if (open && !box.open) box.showModal();
		if (!open && box.open) box.close();
	});
</script>

{#if open}
	<dialog
		bind:this={box}
		aria-labelledby={id}
		class="card max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-hidden p-0 {wide ? 'max-w-4xl' : 'max-w-xl'}"
		onclose={() => {
			open = false;
			onclose?.();
		}}
		onclick={(e) => e.target === box && box?.close()}
	>
		<div class="flex max-h-[92dvh] flex-col">
			<header class="border-line flex items-center gap-3 border-b px-4 py-2.5">
				<h2 {id} class="min-w-0 flex-1 break-words">{title}</h2>
				<button type="button" class="btn icon ghost" aria-label={t('close')} onclick={() => box?.close()}>
					<Icon name="close" />
				</button>
			</header>
			<div class="min-h-0 flex-1 overflow-y-auto p-4">{@render children()}</div>
			{#if footer}<footer class="border-line flex flex-wrap justify-end gap-2 border-t px-4 py-3">
					{@render footer()}
				</footer>{/if}
		</div>
	</dialog>
{/if}
