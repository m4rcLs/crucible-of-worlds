<script lang="ts">
	import { colors, symbols } from '#lib/engine/catalog.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	let {
		color = $bindable(),
		symbol = $bindable(),
		taken = []
	}: { color: string; symbol: string; taken?: string[] } = $props();
</script>

<fieldset class="mt-4">
	<legend class="label">{t('color')}</legend>
	<div class="flex flex-wrap gap-2">
		{#each colors as c, i (c)}
			<button
				type="button"
				class="grid size-10 place-items-center rounded-full text-white disabled:opacity-25"
				class:ring={color === c}
				style:background={c}
				style:outline={color === c ? '3px solid var(--text)' : undefined}
				style:outline-offset="2px"
				disabled={taken.includes(c)}
				aria-pressed={color === c}
				aria-label={t(`color_${i}`)}
				onclick={() => (color = c)}
			>
				{#if color === c}<Icon name="check" />{/if}
			</button>
		{/each}
	</div>
</fieldset>
<fieldset class="mt-4">
	<legend class="label">{t('symbol')}</legend>
	<div class="flex flex-wrap gap-2">
		{#each symbols as x (x)}
			<button
				type="button"
				class="btn icon"
				aria-pressed={symbol === x}
				aria-label={t(`symbol_${x}`)}
				onclick={() => (symbol = x)}
			>
				<Icon name={x} size={22} />
			</button>
		{/each}
	</div>
</fieldset>
