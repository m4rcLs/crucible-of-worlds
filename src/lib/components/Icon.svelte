<script lang="ts">
	import { ICONS, SYMBOLS } from '#lib/icons.ts';
	let { name, size = 18, label = '' }: { name: string; size?: number; label?: string } = $props();
	const solid = $derived(SYMBOLS[name]);
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	class="shrink-0"
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
	aria-hidden={label ? undefined : 'true'}
	fill={solid ? 'currentColor' : 'none'}
	fill-rule="evenodd"
	stroke={solid ? 'none' : 'currentColor'}
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
>
	<path d={solid ?? ICONS[name] ?? ''} />
</svg>
