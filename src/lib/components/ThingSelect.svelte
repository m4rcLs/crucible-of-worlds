<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { alive, TABLE, type Thingy } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';

	/** Chooses a race, city, avatar and so on. The value is "city:c3", or only the id with a single type. */
	let {
		value = $bindable(),
		types,
		label,
		filter = () => true,
		none = '',
		onchange
	}: {
		value?: string;
		types: Thingy[];
		label: string;
		filter?: (x: any, t: Thingy) => boolean;
		none?: string;
		onchange?: () => void;
	} = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const id = $props.id();
	const lists = $derived(
		types.map((k) => ({
			t: k,
			list: alive(s[TABLE[k]] as Record<string, any>)
				.filter((x) => filter(x, k))
				.sort((a, b) => a.name.localeCompare(b.name))
		}))
	);
	const key = (k: string, x: string) => (types.length > 1 ? `${k}:${x}` : x);
	const all = $derived(lists.flatMap((l) => l.list.map((x) => key(l.t, x.id))));
	const mine = $derived(
		types.length === 1 ? lists[0].list.filter((x) => x.by === lobby.me || x.creators?.includes(lobby.me)) : []
	);
	// With only one possibility, or only one of their own, there is nothing to choose.
	$effect(() => {
		if (value && !all.includes(value)) value = '';
		if (!value && !none && all.length === 1) value = all[0];
		else if (!value && !none && mine.length === 1) value = mine[0].id;
	});
	const by = (x: any) => {
		const seat = s.seats[x.by];
		return seat && seat.id !== lobby.me ? ` (${seat.name})` : '';
	};
</script>

<div>
	<label class="label" for={id}>{label}</label>
	<select {id} class="field" bind:value onchange={() => onchange?.()}>
		<option value="">{none || t('choose')}</option>
		{#each lists as l (l.t)}
			{#if types.length > 1 && l.list.length}
				<optgroup label={t(`things_${l.t}`)}>
					{#each l.list as x (x.id)}<option value={key(l.t, x.id)}>{x.name}{by(x)}</option>{/each}
				</optgroup>
			{:else}
				{#each l.list as x (x.id)}<option value={key(l.t, x.id)}>{x.name}{by(x)}</option>{/each}
			{/if}
		{/each}
	</select>
	{#if !all.length && !none}<p class="hint mt-1">{t('nothing_there')}</p>{/if}
</div>
