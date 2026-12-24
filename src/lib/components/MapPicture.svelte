<script lang="ts">
	import { onMount } from 'svelte';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { newGame } from '#lib/engine/index.ts';
	import { generate } from '#lib/engine/generator.ts';
	import { MapView } from '#lib/map/view.ts';
	/** A small living world as decoration for the start page. */
	let box: HTMLElement;
	let a: HTMLCanvasElement;
	let b: HTMLCanvasElement;
	onMount(() => {
		const s = newGame('', 'en');
		s.settings.map.w = 34;
		s.settings.map.h = 14;
		const map = generate(s, { seed: 4219, template: 'islands', land: 48, rough: 60, mountains: 12, rivers: 4 });
		const paint = (from: string, to: (i: number) => string | null) =>
			map.terrain.forEach((v, i) => v === from && (map.terrain[i] = (to(i) ?? v) as 'forest'));
		paint('grass', (i) =>
			i % 34 < 9 ? 'forest' : i % 34 > 26 ? 'jungle' : i % 7 === 0 ? 'enchanted' : i % 34 > 20 ? 'desert' : null
		);
		map.climate = map.climate.map((_, i) =>
			i < 34 * 3 && i % 34 < 14 ? 'snow' : i % 34 > 25 && i > 34 * 6 && i < 34 * 11 ? 'rain' : 'temperate'
		);
		const view = new MapView(box, a, b, { cover: true });
		view.set({ map, look: prefs.look, motion: prefs.motion, layers: { ...prefs.layers, grid: false } });
		return () => view.destroy();
	});
</script>

<div bind:this={box} class="pointer-events-none relative h-full w-full">
	<canvas bind:this={a} class="absolute inset-0 h-full w-full"></canvas>
	<canvas bind:this={b} class="absolute inset-0 h-full w-full"></canvas>
</div>
