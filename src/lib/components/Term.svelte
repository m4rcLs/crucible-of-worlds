<script lang="ts">
	import { tip } from '#lib/client/tip.svelte.ts';
	import { t } from '#lib/i18n.ts';
	/** A word with its explanation. Works with mouse, keyboard and touch. */
	let { id, text = '' }: { id: string; text?: string } = $props();
</script>

<button
	type="button"
	class="term"
	{@attach tip(() => ({ title: t(`g_${id}_t`), text: t(`g_${id}_s`), glossary: id }), true)}
>
	{text || t(`g_${id}_t`)}
</button>
