<script lang="ts">
	import { godKind, godTitle } from '#lib/content/house.ts';
	import { GODS } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	/** One god: name, what feeds it, and what it is like. */
	let { age, god }: { age: number; god: number } = $props();
</script>

<div class="flex items-start gap-2.5">
	<span class="text-accent mt-0.5"><Icon name="god" size={26} /></span>
	<div class="min-w-0 flex-1">
		<h3 class="text-xl leading-tight">{godTitle(age, god)}</h3>
		<p class="hint">{godKind(age, god)}</p>
	</div>
</div>
<p class="mt-2">
	{t('god_fed')}
	{t(`god_${age}_${god}_f`)}: <strong class="whitespace-nowrap">{t('marks_n', { n: GODS[age][god].marks })}</strong>
</p>
<p class="mt-2 font-serif italic">{t(`god_${age}_${god}_c`)}.</p>
