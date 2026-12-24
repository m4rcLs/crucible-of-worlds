<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { tip } from '#lib/client/tip.svelte.ts';
	import { raceColor } from '#lib/colors.ts';
	import { ties, type Tie } from '#lib/content/ties.ts';
	import type { Game } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	/** How the peoples of a world hang together. The list below says the same in words. */
	let { game }: { game: Game } = $props();
	const lobby = getLobby();
	let w = $state(560);
	const kinds = ['alliance', 'war', 'descent'] as const;
	const h = $derived(Math.min(620, Math.max(240, 150 + Object.keys(game.races).length * 34 + (w < 420 ? 60 : 0))));
	const web = $derived(ties(game, w, h));
	const at = $derived(new Map(web.nodes.map((n) => [n.id, n])));
	const name = (id: string) => game.races[id]?.name ?? '?';
	const line = (l: Tie) => {
		const [a, b] = [at.get(l.a)!, at.get(l.b)!];
		const [dx, dy] = [b.x - a.x, b.y - a.y];
		const d = Math.hypot(dx, dy) || 1;
		// A bend keeps apart what connects the same two peoples in different ways.
		const bend = l.kind === 'descent' ? 0 : l.kind === 'war' ? 16 : -16;
		const [mx, my] = [(a.x + b.x) / 2 - (dy / d) * bend, (a.y + b.y) / 2 + (dx / d) * bend];
		const end = (n: { x: number; y: number; r: number }) => {
			const k = Math.hypot(mx - n.x, my - n.y) || 1;
			return [n.x + ((mx - n.x) / k) * (n.r + 5), n.y + ((my - n.y) / k) * (n.r + 5)];
		};
		const [p, q] = [end(a), end(b)];
		return { d: `M${p} Q${mx},${my} ${q}`, x: (a.x + b.x + 2 * mx) / 4, y: (a.y + b.y + 2 * my) / 4 };
	};
	const about = (n: (typeof web.nodes)[number]) =>
		[n.name, n.gone ? t('gone') : t('ties_cities', { n: n.cities }), ...n.orders].join(' · ');
</script>

{#snippet stroke(kind: Tie['kind'], d: string)}
	{#if kind === 'alliance'}
		<path {d} class="line good" stroke-width="7" /><path {d} class="line inside" stroke-width="2.5" />
	{:else if kind === 'war'}<path {d} class="line bad" stroke-width="3" stroke-dasharray="7 5" />
	{:else}<path {d} class="line plain" stroke-width="1.6" marker-end="url(#tie-arrow)" />{/if}
{/snippet}

<div class="p-4" bind:clientWidth={w}>
	{#if !web.nodes.length}<p class="hint">{t('ties_none')}</p>
	{:else}
		<ul class="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
			{#each kinds as k (k)}<li class="flex items-center gap-2">
					<svg width="34" height="12" aria-hidden="true">
						{@render stroke(k, k === 'descent' ? 'M1 6H24' : 'M1 6H33')}
					</svg>
					{t(`ties_${k}`)}
				</li>{/each}
		</ul>
		<svg viewBox="0 0 {w} {h}" class="block w-full" role="group" aria-label={t('ties_title')}>
			<defs>
				<marker id="tie-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto">
					<path d="M0 0L8 4L0 8Z" fill="var(--muted)" />
				</marker>
			</defs>
			{#each web.ties as l (l.a + l.b + l.kind)}
				{@const p = line(l)}
				<g class="tie">
					{@render stroke(l.kind, p.d)}
					{#if l.kind === 'war'}<text class="mark" x={p.x} y={p.y}>⚔</text>{/if}
				</g>
			{/each}
			{#each web.nodes as n (n.id)}
				<a href="#race:{n.id}" class={['node', { 'opacity-55': n.gone }]} aria-label={about(n)} {@attach tip(about(n))}>
					<circle
						cx={n.x}
						cy={n.y}
						r={n.r}
						fill={raceColor(game, n.id)}
						stroke-dasharray={n.gone ? '4 4' : undefined}
					/>
					{#if lobby.album[`race:${n.id}`]}<image
							href={lobby.album[`race:${n.id}`]}
							x={n.x - n.r + 2}
							y={n.y - n.r + 2}
							width={2 * n.r - 4}
							height={2 * n.r - 4}
							style:clip-path="circle(50%)"
						/>{/if}
					{#if n.cities}<text class="count" x={n.x} y={n.y}>{n.cities}</text>{/if}
					{#each n.orders.slice(0, 6) as o, i (i)}
						{@const a = -Math.PI / 2 + (i - (Math.min(6, n.orders.length) - 1) / 2) * 0.62}
						<rect
							class="order"
							data-name={o}
							x={n.x + Math.cos(a) * (n.r + 2) - 4.5}
							y={n.y + Math.sin(a) * (n.r + 2) - 4.5}
							width="9"
							height="9"
							transform="rotate(45 {n.x + Math.cos(a) * (n.r + 2)} {n.y + Math.sin(a) * (n.r + 2)})"
						/>
					{/each}
					<text class="name" x={n.x} y={n.y + n.r + 17}>{n.name}</text>
				</a>
			{/each}
		</svg>
		<p class="hint mt-1">{t('ties_note')}</p>
		{#each kinds as k (k)}
			{@const list = web.ties.filter((l) => l.kind === k)}
			{#if list.length}
				<h3 class="mt-4 mb-1">{t(`ties_${k}`)}</h3>
				<ul class="space-y-0.5">
					{#each list as l (l.a + l.b)}<li>
							{t(k === 'descent' ? 'ties_from' : 'ties_with', { a: name(l.a), b: name(l.b) })}
						</li>{/each}
				</ul>
			{/if}
		{/each}
	{/if}
</div>

<style>
	.line {
		fill: none;
		stroke-linecap: round;
	}
	.good {
		stroke: var(--good);
	}
	.inside {
		stroke: var(--panel);
	}
	.bad {
		stroke: var(--bad);
	}
	.plain {
		stroke: var(--muted);
	}
	.node circle {
		stroke: var(--text);
		stroke-width: 1.5;
		transition: stroke-width 0.15s;
	}
	.node:is(:hover, :focus-visible) circle {
		stroke-width: 3.5;
	}
	.node:focus-visible {
		outline: none;
	}
	.node:focus-visible circle {
		stroke: var(--ring);
	}
	.order {
		fill: var(--panel);
		stroke: var(--text);
		stroke-width: 1.3;
	}
	text {
		text-anchor: middle;
		dominant-baseline: central;
		paint-order: stroke;
		stroke-linejoin: round;
	}
	.name {
		font-family: var(--font-serif);
		font-weight: 600;
		font-size: 15px;
		fill: var(--text);
		stroke: var(--panel);
		stroke-width: 4px;
	}
	.count {
		font-weight: 700;
		font-size: 14px;
		fill: #fff;
		stroke: rgb(0 0 0 / 0.55);
		stroke-width: 3px;
	}
	.mark {
		font-size: 17px;
		fill: var(--bad);
		stroke: var(--panel);
		stroke-width: 4px;
	}
</style>
