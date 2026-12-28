<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { pop, still } from '#lib/client/motion.ts';
	import { hexLine } from '#lib/content/hex.ts';
	import type { Game } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import type { MapView } from '#lib/map/view.ts';
	/** Where players point at the map, each in their own colour. */
	let { game, view }: { game: Game; view: MapView | null } = $props();
	const lobby = getLobby();
	const list = $derived(
		Object.entries(lobby.pointers).flatMap(([id, spot]) =>
			lobby.s.seats[id] ? [{ seat: lobby.s.seats[id], spot }] : []
		)
	);
	const nodes: Record<string, HTMLElement | undefined> = {};
	/** Where each pointer is drawn. It glides to the place that was sent last. */
	const at = new Map<string, [number, number]>();
	const some = $derived(list.length > 0);
	$effect(() => {
		if (!some || !view) return;
		const v = view;
		let last = performance.now();
		let frame = 0;
		const step = (now: number) => {
			frame = requestAnimationFrame(step);
			const f = still() ? 1 : 1 - Math.exp(-(now - last) / 45);
			last = now;
			for (const id of at.keys()) if (!lobby.pointers[id]) at.delete(id);
			for (const [id, p] of Object.entries(lobby.pointers)) {
				const [x, y] = (id !== lobby.me && at.get(id)) || [p.x, p.y];
				const here: [number, number] = [x + (p.x - x) * f, y + (p.y - y) * f];
				at.set(id, here);
				const node = nodes[id];
				const box = node?.parentElement;
				if (!node || !box) continue;
				const [px, py] = v.onScreen(...here);
				// Outside the visible part, the pointer waits at the edge and shows the way.
				const cx = Math.min(box.clientWidth - 22, Math.max(22, px));
				const cy = Math.min(box.clientHeight - 22, Math.max(22, py));
				const out = cx !== px || cy !== py;
				node.style.transform = `translate(${cx}px, ${cy}px)`;
				node.classList.toggle('out', out);
				node.classList.toggle('left', cx > box.clientWidth - 150);
				// The tip looks to the upper left by itself.
				node.style.setProperty('--turn', out ? `${Math.atan2(py - cy, px - cx) + (Math.PI * 3) / 4}rad` : '0rad');
			}
		};
		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});
	/** Read out once per appearance. */
	let heard = $state('');
	let known = new Set<string>();
	$effect(() => {
		const others = list.filter((x) => x.seat.id !== lobby.me);
		const fresh = others.find((x) => !known.has(x.seat.id));
		known = new Set(others.map((x) => x.seat.id));
		if (fresh && view)
			heard = t('point_heard', { name: fresh.seat.name, place: hexLine(game, view.hexOf(fresh.spot.x, fresh.spot.y)) });
	});
</script>

<div class="pointer-events-none absolute inset-0 z-[9] overflow-hidden" aria-hidden="true" data-testid="pointers">
	{#each list as { seat, spot } (seat.id)}
		<div class="spot absolute top-0 left-0" bind:this={nodes[seat.id]} style:--c={seat.color}>
			{#key spot.ring}<span class="ring"></span>{/key}
			<div in:pop>
				<svg viewBox="0 0 24 24" width="26" height="26"><path d="M2 2 21 10.500 12.500 13 9.500 21z" /></svg>
				<span class="name">{seat.name}</span>
			</div>
		</div>
	{/each}
</div>
<span class="sr-only" aria-live="polite">{heard}</span>

<style>
	svg {
		position: absolute;
		top: -2px;
		left: -2px;
		overflow: visible;
		transform: rotate(var(--turn, 0rad));
		transform-origin: 2px 2px;
		filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.45));
	}
	path {
		fill: var(--c);
		stroke: white;
		stroke-width: 1.8;
		stroke-linejoin: round;
	}
	.name {
		position: absolute;
		top: 20px;
		left: 18px;
		max-width: 9rem;
		overflow: hidden;
		padding: 0.05rem 0.55rem;
		border: 1px solid white;
		border-radius: 99px;
		background: var(--c);
		color: white;
		font-size: 0.8rem;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.spot:global(.left) .name {
		right: 6px;
		left: auto;
	}
	.spot:global(.out) .name {
		top: 14px;
	}
	.ring {
		position: absolute;
		width: 74px;
		height: 74px;
		margin: -37px;
		border: 3px solid var(--c);
		border-radius: 50%;
		opacity: 0;
		animation: ring 0.9s ease-out;
	}
	@keyframes ring {
		from {
			opacity: 0.95;
			transform: scale(0.1);
		}
		to {
			opacity: 0;
			transform: scale(1);
		}
	}
</style>
