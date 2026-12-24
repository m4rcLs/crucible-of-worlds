<script lang="ts">
	import { callings, climates, forms, terrains } from '#lib/engine/catalog.ts';
	import type { Condition } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	/** When a strength, weakness or artifact counts. */
	let { value = $bindable(), lead = true }: { value: Condition; lead?: boolean } = $props();
	const lists = { form: forms, calling: callings, terrain: terrains, climate: climates } as const;
	const kinds = $derived([
		'always',
		'attack',
		'defence',
		...(lead ? ['lead'] : []),
		'form',
		'calling',
		'terrain',
		'climate'
	]);
	const list = $derived(lists[value.on as 'form'] as readonly string[] | undefined);
	function change(on: string) {
		const l = lists[on as 'form'] as readonly string[] | undefined;
		value = (l ? { on, is: l[0] } : { on }) as Condition;
	}
</script>

<div class="flex gap-1.5">
	<select class="field" value={value.on} aria-label={t('when')} onchange={(e) => change(e.currentTarget.value)}>
		{#each kinds as k (k)}<option value={k}>{t(`when_${k}`)}</option>{/each}
	</select>
	{#if list && 'is' in value}
		<select
			class="field"
			value={value.is}
			aria-label={t(`when_${value.on}`)}
			onchange={(e) => (value = { on: value.on, is: e.currentTarget.value } as Condition)}
		>
			{#each list as x (x)}<option value={x}>{t(`${value.on}_${x}`)}</option>{/each}
		</select>
	{/if}
</div>
