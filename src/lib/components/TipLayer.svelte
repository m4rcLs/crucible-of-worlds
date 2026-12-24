<script lang="ts">
	import { hideTip, keepTip, tips } from '#lib/client/tip.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import { isTerm } from '#lib/content/glossary.ts';
	import { t } from '#lib/i18n.ts';
	import Points from './Points.svelte';
	import Say from './Say.svelte';
	let box = $state<HTMLElement>();
	let w = $state(0);
	const x = $derived(tips.open ? Math.max(8, Math.min(innerWidth - w - 8, tips.open.x - w / 2)) : 0);
	// Tooltips also have to appear above open dialogs, which lie in the browser's top layer.
	$effect(() => {
		if (!box) return;
		if (tips.open) {
			if (box.matches(':popover-open')) box.hidePopover();
			box.showPopover();
		} else if (box.matches(':popover-open')) box.hidePopover();
	});
</script>

<svelte:window
	onkeydown={(e) => e.key === 'Escape' && tips.open && (hideTip(), e.stopPropagation())}
	onscrollcapture={() => tips.open && hideTip()}
/>
<svelte:document onclick={() => tips.open && hideTip()} />

<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
	bind:this={box}
	bind:offsetWidth={w}
	popover="manual"
	role="tooltip"
	aria-live="polite"
	class="tip card high"
	style:left="{x}px"
	style:top="{tips.open?.y ?? 0}px"
	style:transform={tips.open?.below ? 'none' : 'translateY(-100%)'}
	onpointerenter={keepTip}
	onpointerleave={() => hideTip(160)}
	onclick={(e) => e.stopPropagation()}
>
	{#if tips.open}
		{#if tips.open.title}<strong class="block font-serif text-base">
				{#if tips.open.glossary === 'power'}<Points n={tips.open.title} />{:else}{tips.open.title}{/if}
			</strong>{/if}
		<span class="block whitespace-pre-line"><Say text={tips.open.text} /></span>
		{#if tips.open.rows?.length}
			<table class="mt-1.5 w-full">
				<tbody>
					{#each tips.open.rows as [name, value], i (i)}
						<tr class={i === tips.open.rows.length - 1 ? 'border-line border-t font-semibold' : ''}>
							<td class="pr-4">{name}</td>
							<td class="text-right tabular-nums">{value}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
		{#if tips.open.glossary && isTerm(tips.open.glossary)}
			<button
				type="button"
				class="text-accent mt-1.5 font-semibold underline"
				onclick={() => {
					ui.glossary = tips.open?.glossary ?? null;
					hideTip();
				}}
			>
				{t('more')}
			</button>
		{/if}
	{/if}
</div>

<style>
	.tip {
		position: fixed;
		margin: 0;
		inset: auto;
		width: max-content;
		max-width: min(20rem, calc(100vw - 16px));
		padding: 0.6rem 0.8rem;
		font-size: 0.9rem;
		line-height: 1.4;
		color: var(--text);
	}
	.tip:popover-open {
		animation: fade 0.16s ease-out;
	}
</style>
