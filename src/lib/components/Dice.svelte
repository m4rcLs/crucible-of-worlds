<script lang="ts">
	import { onMount } from 'svelte';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	/** Rolls for a moment and then shows the values from the server. */
	let { values, quiet = false, size = 22 }: { values: number[]; quiet?: boolean; size?: number } = $props();
	let rolling = $state<number[] | null>(null);
	const spots: Record<number, number[]> = {
		1: [4],
		2: [0, 8],
		3: [0, 4, 8],
		4: [0, 2, 6, 8],
		5: [0, 2, 4, 6, 8],
		6: [0, 2, 3, 5, 6, 8]
	};
	onMount(() => {
		if (quiet || prefs.motion === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		let n = 0;
		const timer = setInterval(() => {
			rolling = n++ < 9 ? values.map(() => 1 + Math.floor(Math.random() * 6)) : null;
			if (!rolling) clearInterval(timer);
		}, 75);
		return () => clearInterval(timer);
	});
</script>

<span class="inline-flex gap-1" role="img" aria-label={values.join(' + ')}>
	{#each rolling ?? values as v, i (i)}
		<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" class={rolling ? 'rotate-12' : ''}>
			<rect x="1" y="1" width="22" height="22" rx="5" fill="var(--panel)" stroke="var(--text)" stroke-width="1.6" />
			{#each spots[v] as p (p)}<circle
					cx={6 + (p % 3) * 6}
					cy={6 + Math.floor(p / 3) * 6}
					r="2"
					fill="var(--text)"
				/>{/each}
		</svg>
	{/each}
</span>
