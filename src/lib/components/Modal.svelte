<script lang="ts">
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { still } from '#lib/client/motion.ts';
	import { windows } from '#lib/client/windows.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	let {
		open = $bindable(true),
		title,
		wide = false,
		fit = false,
		patient = false,
		onclose,
		children,
		footer
	}: {
		open?: boolean;
		title: string;
		wide?: boolean;
		/** Only as wide as what is inside. */
		fit?: boolean;
		/** Opens by itself, so it waits until no other window is open. */
		patient?: boolean;
		onclose?: () => void;
		children: Snippet;
		footer?: Snippet;
	} = $props();
	let box = $state<HTMLDialogElement>();
	const id = $props.id();
	/** Stays true until the dialog has faded out. */
	let shown = $state(untrack(() => open && !patient));
	let leaving = false;
	const listed = $derived(windows.open.includes(id));
	const top = $derived(windows.open.at(-1) === id);
	/** Another window took the place of this one. It stays as it is and comes back afterwards. */
	const covered = $derived(listed && !top);
	/** Leads back to the window it was opened from. */
	let nested = $state(false);
	$effect(() => {
		if (open) untrack(() => windows.add(id, patient));
	});
	$effect(() => {
		if (top) nested = windows.open.length > 1;
	});
	$effect(() => {
		if (open && listed) shown = true;
		if (!open && !box) untrack(() => windows.drop(id));
		if (!box) return;
		if (open && listed && !box.open) box.showModal();
		if (!open && box.open) untrack(shut);
	});
	onDestroy(() => windows.drop(id));
	function shut() {
		if (!box?.open || leaving) return;
		const hidden = covered;
		windows.drop(id);
		if (still() || hidden) return box.close();
		leaving = true;
		const how = { duration: 170, easing: 'ease-in', fill: 'forwards' } as const;
		box.animate({ opacity: 0, transform: 'translateY(12px) scale(0.98)' }, how);
		box.animate({ opacity: 0 }, { ...how, pseudoElement: '::backdrop' });
		// Closing for real gives the focus back to where it was.
		setTimeout(() => {
			leaving = false;
			box?.close();
		}, 170);
	}
</script>

{#if shown}
	<dialog
		bind:this={box}
		aria-labelledby={id}
		class={[
			'card max-h-[92dvh] overflow-hidden p-0',
			fit ? 'w-fit max-w-[calc(100vw-1.5rem)]' : `w-[calc(100vw-1.5rem)] ${wide ? 'max-w-4xl' : 'max-w-xl'}`,
			{ covered, nested }
		]}
		oncancel={(e) => {
			if (e.target !== box) return;
			e.preventDefault();
			shut();
		}}
		onclose={(e) => {
			if (e.target !== box) return;
			windows.drop(id);
			shown = open = false;
			onclose?.();
		}}
		onclick={(e) => e.target === box && shut()}
	>
		<div class="flex max-h-[92dvh] flex-col">
			<header class="cloth border-line flex items-center gap-3 border-b px-4 py-2.5">
				{#if nested}<button type="button" class="btn small" onclick={shut}>
						<Icon name="back" size={16} />{t('back')}
					</button>{/if}
				<h2 {id} class="min-w-0 flex-1 break-words">{title}</h2>
				{#if !nested}<button type="button" class="btn icon ghost" aria-label={t('close')} onclick={shut}>
						<Icon name="close" />
					</button>{/if}
			</header>
			<div class="min-h-0 flex-1 scroll-y p-4">{@render children()}</div>
			{#if footer}<footer class="cloth border-line flex flex-wrap justify-end gap-2 border-t px-4 py-3">
					{@render footer()}
				</footer>{/if}
		</div>
	</dialog>
{/if}
