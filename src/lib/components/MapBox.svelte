<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { rise } from '#lib/client/motion.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { hexLine } from '#lib/content/hex.ts';
	import type { Game, WorldMap } from '#lib/engine/index.ts';
	import { step } from '#lib/engine/hex.ts';
	import { t } from '#lib/i18n.ts';
	import { MapView, type Layers, type Marks } from '#lib/map/view.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import Icon from './Icon.svelte';
	import Pointers from './Pointers.svelte';

	let {
		game,
		map = null,
		marks = {},
		layers = null,
		view = $bindable(null),
		onpick,
		onrace,
		onhover,
		children
	}: {
		game: Game;
		/** Another map than that of the game, for previews. */
		map?: WorldMap | null;
		marks?: Partial<Marks>;
		layers?: Layers | null;
		view?: MapView | null;
		onpick?: (hex: number) => void;
		onhover?: (hex: number) => void;
		/** The name of a people on the map was chosen. */
		onrace?: (race: string, hex: number) => void;
		children?: Snippet;
	} = $props();

	const lobby = getLobby();
	let box: HTMLElement;
	let low: HTMLCanvasElement;
	let top: HTMLCanvasElement;
	let cursor = $state(-1);
	let hover = $state.raw<{ hex: number; x: number; y: number; race?: string }>({ hex: -1, x: 0, y: 0 });
	let width = $state(0);
	let choose = $state(false);
	const shown = $derived(map ?? game.map);
	const names: (keyof Layers)[] = ['climate', 'align', 'territory', 'shaped', 'tokens', 'pictures', 'labels', 'grid'];

	onMount(() => {
		const v = new MapView(box, low, top, {
			onPick: (h) => {
				cursor = h;
				onpick?.(h);
			},
			onRace: (race, hex) => {
				cursor = hex;
				onrace?.(race, hex);
			},
			onHover: (hex, x, y, race) => {
				if (hex !== hover.hex) onhover?.(hex);
				hover = { hex, x, y, race };
				mouse = x || y ? [x, y] : null;
			},
			onPoint: (x, y, tap) => point(x, y, tap)
		});
		view = v;
		return () => {
			view = null;
			v.destroy();
		};
	});
	let night = $state(0);
	onMount(() => {
		const m = matchMedia('(prefers-color-scheme: dark)');
		const f = () => night++;
		m.addEventListener('change', f);
		return () => m.removeEventListener('change', f);
	});
	$effect(() => {
		void [prefs.theme, night];
		view?.set({ backdrop: getComputedStyle(box).backgroundColor });
	});
	$effect(() => view?.set({ look: prefs.look, motion: prefs.motion }));
	$effect(() => view?.set({ pictures: lobby.album }));
	$effect(() => view?.set({ layers: layers ?? { ...prefs.layers } }));
	$effect(() => view?.set({ game: map ? { ...game, map } : game }));
	$effect(() =>
		view?.set({
			marks: {
				snap: true,
				names: !!onrace,
				selected: -1,
				area: [],
				ok: true,
				targets: null,
				cursor: focused ? cursor : -1,
				...marks
			}
		})
	);

	/** Pointing at places so that everyone sees it: switched on, or while P is held. */
	const able = $derived(!map && !!lobby.me && !lobby.seat?.muted);
	let steady = $state(false);
	let held = $state(false);
	const pointing = $derived(able && (steady || held));
	/** Where the mouse is on the map. */
	let mouse: [number, number] | null = null;
	let spot: [number, number] | null = null;
	function point(x: number, y: number, tap = false) {
		spot = [x, y];
		lobby.point(x, y, tap);
	}
	/** Points at the hex the arrow keys have reached. */
	function pointCursor(tap = false) {
		const at = view && cursor >= 0 && view.spot(...view.position(cursor));
		if (at) point(...at, tap);
	}
	$effect(() => {
		if (!view) return;
		view.pointing = pointing;
		if (pointing) hover = { hex: -1, x: 0, y: 0 };
	});
	$effect(() => {
		if (!held) return;
		// A pointer that rests stays visible for as long as the key is held.
		const again = setInterval(() => spot && lobby.point(...spot), 1000);
		return () => clearInterval(again);
	});
	function press(e: KeyboardEvent) {
		if (e.key === 'Escape') steady = false;
		if (e.key.toLowerCase() !== 'p' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !able) return;
		if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable], dialog'))
			return;
		const at = mouse && view?.spot(...mouse);
		// The key belongs to the map: the mouse is over it, or it has the focus.
		if (!at && !(focused && cursor >= 0)) return;
		held = true;
		if (at) point(...at);
		else pointCursor();
	}

	let focused = $state(false);
	function key(e: KeyboardEvent) {
		if (!shown || !view || e.target !== e.currentTarget) return;
		if (e.key === '+' || e.key === '=') view.zoom(1.3);
		else if (e.key === '-') view.zoom(1 / 1.3);
		else if (e.key === '0') view.fit();
		else if (e.key === 'Enter' || e.key === ' ') {
			if (pointing) pointCursor(true);
			else if (cursor >= 0) onpick?.(cursor);
		} else {
			if (cursor < 0) cursor = Math.floor(shown.h / 2) * shown.w + Math.floor(shown.w / 2);
			const odd = Math.floor(cursor / shown.w) & 1;
			// Up and down alternate between left and right, so that the cursor moves in a straight line.
			const dir = {
				ArrowRight: 0,
				ArrowLeft: 3,
				ArrowUp: odd ? 2 : 1,
				ArrowDown: odd ? 4 : 5,
				Home: 2,
				PageUp: 1,
				End: 4,
				PageDown: 5
			}[e.key];
			if (dir === undefined) return;
			const next = step(shown, cursor, dir);
			if (next >= 0) cursor = next;
			view.reveal(cursor);
			onhover?.(cursor);
			if (pointing) pointCursor();
		}
		e.preventDefault();
	}
</script>

<svelte:window
	onkeydown={press}
	onkeyup={(e) => e.key.toLowerCase() === 'p' && (held = false)}
	onblur={() => (held = false)}
/>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	class="relative h-full w-full overflow-hidden bg-table outline-offset-[-3px]"
	bind:this={box}
	bind:clientWidth={width}
	role="application"
	aria-label={t('map_label')}
	aria-describedby="map-help"
	tabindex="0"
	onkeydown={key}
	onfocus={(e) => (focused = e.currentTarget.matches(':focus-visible'))}
	onblur={() => (focused = false)}
>
	<canvas bind:this={low} class="absolute inset-0 h-full w-full"></canvas>
	<div class="lamp" aria-hidden="true"></div>
	<canvas bind:this={top} class="absolute inset-0 h-full w-full touch-none" class:cursor-crosshair={!!onpick}></canvas>
	<span id="map-help" class="sr-only">{t('map_help')}</span>
	<span class="sr-only" aria-live="polite">{focused ? hexLine(game, cursor, shown) : ''}</span>
	<Pointers {game} {view} />
	{#if hover.hex >= 0 && !choose}
		<div
			class="card pointer-events-none absolute z-10 max-w-64 px-2.5 py-1 text-sm"
			style:left="{Math.min(hover.x + 16, width - 230)}px"
			style:top="{hover.y + 18}px"
		>
			{#if hover.race}<strong>{game.races[hover.race]?.name}</strong>
				<span class="hint">{t('people_open')}</span>
			{:else}{hexLine(game, hover.hex, shown)}{/if}
		</div>
	{/if}
	<div class="absolute right-3 bottom-3 z-10 grid gap-1.5">
		{#if choose}
			<div class="card high absolute right-12 bottom-0 w-60 p-3" transition:rise>
				<h3 class="mb-1.5">{t('layers')}</h3>
				{#each names as n (n)}
					<label class="flex min-h-8 items-center gap-2">
						<input
							type="checkbox"
							class="accent-accent size-4"
							bind:checked={prefs.layers[n]}
							onchange={() => prefs.save()}
						/>{t(`layer_${n}`)}
					</label>
				{/each}
				<div class="mt-2 flex gap-1.5">
					{#each ['clean', 'atlas'] as const as l (l)}<button
							type="button"
							class="btn small flex-1"
							aria-pressed={prefs.look === l}
							onclick={() => ((prefs.look = l), prefs.save())}
						>
							{t(`look_${l}`)}
						</button>{/each}
				</div>
				<label class="label mt-2" for="motion">{t('motion')}</label>
				<select id="motion" class="field" bind:value={prefs.motion} onchange={() => prefs.save()}>
					{#each ['full', 'reduced', 'still'] as m (m)}<option value={m}>{t(`motion_${m}`)}</option>{/each}
				</select>
			</div>
		{/if}
		{#if able}<button
				type="button"
				class="btn icon"
				aria-label={t('point')}
				aria-pressed={steady}
				title={t('point_title')}
				onclick={() => {
					steady = !steady;
					if (steady) toast(t('point_on'));
				}}
			>
				<Icon name="pointer" />
			</button>{/if}
		{#if !layers}<button
				type="button"
				class="btn icon"
				aria-label={t('layers')}
				aria-expanded={choose}
				aria-pressed={choose}
				title={t('layers')}
				onclick={() => (choose = !choose)}
			>
				<Icon name="layers" />
			</button>{/if}
		<button
			type="button"
			class="btn icon"
			aria-label={t('zoom_in')}
			title={t('zoom_in')}
			onclick={() => view?.zoom(1.4)}
		>
			<Icon name="plus" />
		</button>
		<button
			type="button"
			class="btn icon"
			aria-label={t('zoom_out')}
			title={t('zoom_out')}
			onclick={() => view?.zoom(1 / 1.4)}
		>
			<Icon name="minus" />
		</button>
		<button type="button" class="btn icon" aria-label={t('zoom_fit')} title={t('zoom_fit')} onclick={() => view?.fit()}>
			<Icon name="fit" />
		</button>
	</div>
	{@render children?.()}
</div>

<style>
	/* The lamp above the table. Names and symbols lie above it and stay clear. */
	.lamp {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: radial-gradient(ellipse 85% 80% at 50% 42%, transparent 45%, var(--gloom) 135%);
	}
</style>
