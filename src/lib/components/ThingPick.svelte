<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import type { Ref } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	/** Things of the world as buttons, large enough for a finger. A long list can be searched. */
	let {
		value = $bindable(),
		items,
		label,
		optional = false
	}: {
		value: Ref | null;
		items: (Ref & { name: string })[];
		label: string;
		optional?: boolean;
	} = $props();
	const lobby = getLobby();
	const id = $props.id();
	let q = $state('');
	const is = (x: Ref) => value?.t === x.t && value.id === x.id;
	const kinds = $derived(new Set(items.map((x) => x.t)).size);
	const list = $derived(items.filter((x) => is(x) || x.name.toLowerCase().includes(q.trim().toLowerCase())));
</script>

<div role="group" aria-labelledby={id}>
	<div class="mb-1 flex items-center gap-3">
		<span {id} class="label !mb-0">
			{label}{#if optional}<span class="text-muted font-normal">&nbsp;· {t('optional')}</span>{/if}
		</span>
		{#if items.length > 12}<input
				type="search"
				class="field !w-40"
				bind:value={q}
				placeholder={t('search')}
				aria-label="{t('search')}: {label}"
			/>{/if}
	</div>
	{#if items.length}
		<div class="flex max-h-52 flex-wrap gap-1.5 scroll-y">
			{#each list as x (`${x.t}:${x.id}`)}<button
					type="button"
					class="btn"
					aria-pressed={is(x)}
					onclick={() => (value = is(x) && optional ? null : { t: x.t, id: x.id })}
				>
					{#if kinds > 1}<Icon name={x.t} size={16} label={t(x.t)} />{/if}{x.name || lobby.s.name}
				</button>{/each}
		</div>
	{:else}<p class="hint">{t('paper_nothing')}</p>{/if}
</div>
