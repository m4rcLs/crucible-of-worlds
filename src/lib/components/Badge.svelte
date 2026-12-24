<script lang="ts">
	import Icon from './Icon.svelte';
	/** A player's colour and symbol. Never the colour alone. */
	let { seat, size = 24 }: { seat: { color: string; symbol: string } | undefined; size?: number } = $props();
</script>

<span
	class="inline-grid shrink-0 place-items-center rounded-full text-white"
	style:background={seat?.color ?? '#5c5f66'}
	style:width="{size}px"
	style:height="{size}px"
>
	<Icon name={seat?.symbol ?? 'star'} size={size * 0.62} />
</span>
