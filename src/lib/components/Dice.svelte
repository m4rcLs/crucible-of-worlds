<script lang="ts">
	import { onMount } from 'svelte';
	import { still } from '#lib/client/motion.ts';
	/** Tumbles for a moment and then shows the values from the server. */
	let {
		values,
		quiet = false,
		size = 22,
		delay = 0
	}: { values: number[]; quiet?: boolean; size?: number; delay?: number } = $props();
	const id = $props.id();
	/** Number of dice that already lie still. */
	let lying = $state(99);
	let faces = $state<number[]>([]);
	const spots: Record<number, number[]> = {
		1: [4],
		2: [0, 8],
		3: [0, 4, 8],
		4: [0, 2, 6, 8],
		5: [0, 2, 4, 6, 8],
		6: [0, 2, 3, 5, 6, 8]
	};
	onMount(() => {
		if (quiet || still()) return;
		const start = performance.now() + delay;
		lying = 0;
		const roll = () => {
			// One die after the other comes to rest.
			lying = Math.max(0, Math.floor((performance.now() - start - 520) / 170));
			faces = values.map(() => 1 + Math.floor(Math.random() * 6));
			if (lying >= values.length) clearInterval(timer);
		};
		const timer = setInterval(roll, 80);
		roll();
		return () => clearInterval(timer);
	});
</script>

<span class="inline-flex gap-1" role="img" aria-label={values.join(' + ')}>
	{#each values as v, i (i)}
		<svg
			viewBox="0 0 24 24"
			width={size}
			height={size}
			aria-hidden="true"
			class={lying <= i ? 'roll' : lying < 99 ? 'land' : ''}
			style:--turn="{i % 2 ? -1 : 1}turn"
		>
			<defs>
				<linearGradient id="{id}-{i}" x1="0" y1="0" x2="0.4" y2="1">
					<stop offset="0" stop-color="#fffaf0" /><stop offset="1" stop-color="#dfd0b2" />
				</linearGradient>
			</defs>
			<rect x="1" y="1" width="22" height="22" rx="5.5" fill="url(#{id}-{i})" stroke="#6d5a38" stroke-width="1" />
			<path d="M3.4 7 Q3.4 3.2 7.2 3.2 H16" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" />
			{#each spots[lying <= i ? (faces[i] ?? v) : v] as p (p)}<circle
					cx={6 + (p % 3) * 6}
					cy={6 + Math.floor(p / 3) * 6}
					r="2"
					fill="#2b2115"
				/>{/each}
		</svg>
	{/each}
</span>

<style>
	svg {
		overflow: visible;
		filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.35));
	}
	.roll {
		animation: tumble 0.48s linear infinite;
	}
	.land {
		animation: land 0.34s var(--ease);
	}
	@keyframes tumble {
		0% {
			transform: none;
		}
		50% {
			transform: translateY(-38%) rotate(calc(var(--turn) / 2)) scale(1.08);
		}
		100% {
			transform: rotate(var(--turn));
		}
	}
	@keyframes land {
		0% {
			transform: translateY(-22%) rotate(-14deg) scale(1.12);
		}
		45% {
			transform: translateY(6%) rotate(4deg) scale(0.96);
		}
		100% {
			transform: none;
		}
	}
</style>
