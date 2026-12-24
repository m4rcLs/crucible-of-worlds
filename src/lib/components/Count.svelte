<script lang="ts">
	import { untrack } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { Tween } from 'svelte/motion';
	import { still } from '#lib/client/motion.ts';
	/** A number that counts to its new value and briefly shows the difference. */
	let { value, delta = false }: { value: number; delta?: boolean } = $props();
	const shown = new Tween(
		untrack(() => value),
		{ easing: cubicOut }
	);
	let old = untrack(() => value);
	let change = $state.raw({ n: 0, by: 0 });
	$effect(() => {
		const to = value;
		untrack(() => {
			if (to === old) return;
			if (delta && !still()) change = { n: change.n + 1, by: to - old };
			old = to;
			void shown.set(to, { duration: still() ? 0 : 650 });
		});
	});
</script>

<span class="relative inline-block tabular-nums">
	{Math.round(shown.current)}{#key change.n}{#if change.n}<span
				class="change {change.by > 0 ? 'text-good' : 'text-bad'}"
				aria-hidden="true"
				data-by={(change.by > 0 ? '+' : '−') + Math.abs(change.by)}
			></span>{/if}{/key}
</span>

<style>
	.change {
		position: absolute;
		left: 100%;
		top: 0;
		margin-left: var(--gap, 0.35em);
		font-size: 0.55em;
		pointer-events: none;
		opacity: 0;
		animation: drift 1.8s ease-out;
	}
	/* Drawn by the style sheet, so that nobody hears or copies it as part of the number. */
	.change::after {
		content: attr(data-by);
	}
	@keyframes drift {
		0% {
			opacity: 0;
			transform: translateY(0.8em);
		}
		15%,
		55% {
			opacity: 1;
			transform: none;
		}
		100% {
			opacity: 0;
			transform: translateY(-0.9em);
		}
	}
</style>
