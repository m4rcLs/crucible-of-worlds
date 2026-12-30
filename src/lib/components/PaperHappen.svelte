<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { FIGHTERS, find, TABLE, type Ref, type Thingy } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import ThingPick from './ThingPick.svelte';
	import Write from './Write.svelte';
	/** Things that nobody pays for: a battle, an end, an artifact that changes hands, or anything else. */
	let { what, onback, ondone }: { what: 'battle' | 'end' | 'hand' | 'note'; onback: () => void; ondone: () => void } =
		$props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const all = (kinds: readonly Thingy[]) =>
		kinds.flatMap((k) =>
			(Object.values(s[TABLE[k]]) as any[])
				.filter((x) => !x.gone && x.alive !== false)
				.map((x) => ({ t: k, id: x.id as string, name: x.name as string }))
		);
	let a = $state<Ref | null>(null);
	let d = $state<Ref | null>(null);
	let won = $state<'a' | 'd' | ''>('');
	let fall = $state(false);
	let target = $state<Ref | null>(null);
	let how = $state('');
	let to = $state<Ref | null>(null);
	let name = $state('');
	let where = $state('');
	let story = $state('');
	const same = (x: Ref | null, y: Ref | null) => !!x && !!y && x.t === y.t && x.id === y.id;
	const word = (x: Ref | null) => (x ? (find(s, x)?.name ?? '') : '');
	const ends = $derived(
		target?.t === 'city' ? ['ruin', 'taken', 'gone'] : target?.t === 'avatar' ? ['dead', 'gone'] : ['gone']
	);
	$effect(() => {
		if (!ends.includes(how)) how = ends[0];
	});
	const masters = $derived(
		what === 'hand'
			? all(['avatar', 'city', 'order'])
			: all(['race']).filter((x) => target?.t !== 'city' || x.id !== s.cities[target.id]?.race)
	);
	const taking = $derived(what === 'hand' || (what === 'end' && how === 'taken'));
	const ready = $derived(
		what === 'battle'
			? !!a && !!d && !same(a, d)
			: what === 'note'
				? !!name.trim()
				: !!target && (!taking || (!!to && masters.some((x) => same(x, to))))
	);
	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!ready) return;
		const about =
			what === 'battle'
				? { a, d, won: won || undefined, fall }
				: what === 'note'
					? { name }
					: { target, how, other: to };
		if ((await lobby.run({ do: 'happen', what, ...about, where, story })).ok) ondone();
	}
</script>

<form class="space-y-4" onsubmit={save}>
	<button type="button" class="btn small" onclick={onback}><Icon name="left" size={16} />{t('paper_other')}</button>
	{#if what === 'battle'}
		<ThingPick bind:value={a} items={all(FIGHTERS)} label={t('paper_attacker')} />
		<ThingPick bind:value={d} items={all(FIGHTERS).filter((x) => !same(x, a))} label={t('paper_defender')} />
		{#if a && d}
			<div role="group" aria-label={t('paper_winner')}>
				<span class="label">{t('paper_winner')}</span>
				<div class="flex flex-wrap gap-1.5">
					{#each [['a', word(a)], ['d', word(d)], ['', t('paper_nobody')]] as const as [k, x] (k)}<button
							type="button"
							class="btn"
							aria-pressed={won === k}
							onclick={() => (won = k)}
						>
							{x}
						</button>{/each}
				</div>
			</div>
			{#if won}<label class="flex items-center gap-2.5">
					<input type="checkbox" class="accent-accent size-5" bind:checked={fall} />
					{t('paper_fall', { name: word(won === 'a' ? d : a) })}
				</label>{/if}
		{/if}
	{:else if what === 'note'}
		<label class="block">
			<span class="label">{t('paper_what')}</span>
			<input class="field" bind:value={name} maxlength="300" autocomplete="off" />
		</label>
	{:else}
		<ThingPick
			bind:value={target}
			items={all(what === 'hand' ? ['artifact'] : ['city', 'avatar', 'army', 'order', 'artifact', 'race'])}
			label={t(what === 'hand' ? 'artifact' : 'paper_target')}
		/>
		{#if what === 'end' && target && ends.length > 1}
			<div class="flex flex-wrap gap-1.5" role="group" aria-label={t('paper_do_end')}>
				{#each ends as x (x)}<button type="button" class="btn" aria-pressed={how === x} onclick={() => (how = x)}>
						{t(`paper_end_${x}`)}
					</button>{/each}
			</div>
		{/if}
		{#if taking && target}<ThingPick bind:value={to} items={masters} label={t('paper_to')} />{/if}
	{/if}
	<details>
		<summary>{t('paper_extra')}</summary>
		<div class="mt-3 space-y-4">
			<label class="block">
				<span class="label">{t('place')}</span>
				<input class="field" bind:value={where} maxlength="120" placeholder={t('paper_where_eg')} />
			</label>
			<div>
				<span class="label" aria-hidden="true">{t('story')}</span>
				<Write bind:value={story} max={4000} label={t('story')} placeholder={t('story_eg')} hint />
			</div>
		</div>
	</details>
	<button class="btn main min-h-12 text-lg" disabled={!ready || lobby.busy}>
		<Icon name="check" />{t('paper_record')}
	</button>
</form>
