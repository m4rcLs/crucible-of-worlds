<script lang="ts">
	import type { Quality } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import ConditionField from './ConditionField.svelte';
	import Icon from './Icon.svelte';
	let {
		list = $bindable(),
		kind,
		max,
		min = 0
	}: { list: Quality[]; kind: 'strength' | 'weakness'; max: number; min?: number } = $props();
</script>

<fieldset>
	<legend class="label">
		{t(`${kind}_list`)}
		<span class="text-muted font-normal">
			({min && list.length < min ? t('at_least', { n: min }) : `${list.length}/${max}`})
		</span>
	</legend>
	{#each list as q, i (i)}
		<div class="border-line mb-2 space-y-1.5 rounded-lg border p-2">
			<div class="flex gap-1.5">
				<input
					class="field"
					bind:value={q.name}
					maxlength="60"
					placeholder={t(`${kind}_eg`)}
					aria-label={t(`${kind}_name`)}
				/>
				<button
					type="button"
					class="btn icon"
					aria-label={t('remove')}
					onclick={() => (list = list.filter((_, n) => n !== i))}
				>
					<Icon name="trash" size={16} />
				</button>
			</div>
			<ConditionField bind:value={q.when} />
		</div>
	{/each}
	{#if list.length < max}<button
			type="button"
			class="btn small"
			onclick={() => (list = [...list, { name: '', when: { on: 'always' } }])}
		>
			<Icon name="plus" size={16} />{t(`${kind}_add`)}
		</button>{/if}
</fieldset>
