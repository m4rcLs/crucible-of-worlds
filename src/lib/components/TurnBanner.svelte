<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { still } from '#lib/client/motion.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	/** A ribbon that greets the player at the start of the turn. The bar below says the same for screen readers. */
	const lobby = getLobby();
	let show = $state(false);
	let before = untrack(() => lobby.mine);
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const mine = lobby.mine;
		untrack(() => {
			if (mine && !before && !still()) {
				show = true;
				clearTimeout(timer);
				timer = setTimeout(() => (show = false), 2600);
			}
			if (!mine) show = false;
			before = mine;
		});
	});
	onDestroy(() => clearTimeout(timer));
</script>

{#if show}
	<div class="ribbon cloth" aria-hidden="true">
		<span><Badge seat={lobby.seat} size={28} />{t(lobby.together ? 'all_turn' : 'your_turn')}</span>
	</div>
{/if}

<style>
	.ribbon {
		position: absolute;
		z-index: 15;
		right: 0;
		bottom: 18%;
		left: 0;
		pointer-events: none;
		border-block: 1px solid var(--accent);
		box-shadow: 0 6px 18px var(--gloom);
		animation: ribbon 2.6s var(--ease) both;
	}
	.ribbon span {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.7rem;
		padding: 0.7rem 1rem;
		font-family: var(--font-serif);
		font-size: clamp(1.3rem, 3vw, 1.9rem);
		font-weight: 600;
		animation: words 2.6s var(--ease) both;
	}
	@keyframes ribbon {
		0% {
			clip-path: inset(0 50%);
		}
		20%,
		82% {
			clip-path: inset(-1.6rem 0);
			opacity: 1;
		}
		100% {
			clip-path: inset(-1.6rem 0);
			opacity: 0;
		}
	}
	@keyframes words {
		0%,
		8% {
			opacity: 0;
			letter-spacing: 0.35em;
		}
		32%,
		100% {
			opacity: 1;
			letter-spacing: 0.02em;
		}
	}
</style>
