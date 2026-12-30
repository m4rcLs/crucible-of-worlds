<script lang="ts">
	import { untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { artifactKinds, buildings, climates, forms, kinds, orderKinds, terrains } from '#lib/engine/catalog.ts';
	import { activeSeat, LOOSE, named, priceOf, TARGETS, TASKS, type Ref } from '#lib/engine/index.ts';
	import type { CostKey } from '#lib/engine/settings.ts';
	import { t } from '#lib/i18n.ts';
	import type { NameKind } from '#lib/names/index.ts';
	import { partners, targets, type Deed } from '#lib/npc/rolls.ts';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import NameField from './NameField.svelte';
	import PaperHappen from './PaperHappen.svelte';
	import Points from './Points.svelte';
	import ThingPick from './ThingPick.svelte';
	import Write from './Write.svelte';

	/** Records an action: tap the power, choose or name what it is about, done. Everything else can wait. */
	let { preset = null, onclose }: { preset?: Deed | null; onclose: () => void } = $props();
	const lobby = getLobby();
	const id = $props.id();
	const s = $derived(lobby.s);
	const GROUPS: [string, CostKey[]][] = [
		['shape', ['shapeLand', 'shapeClimate', 'purifyLand', 'corruptLand']],
		['peoples', ['createRace', 'createSubrace', 'createOrder', 'createAvatar', 'resurrect']],
		['command', ['commandRace', 'commandCity', 'commandOrder', 'commandAvatar']],
		['advance', ['advanceRace', 'advanceCity', 'purifyRace', 'corruptRace', 'purifyCity', 'corruptCity']],
		['fate', ['event', 'catastrophe']]
	];
	const HAPPEN = ['battle', 'end', 'hand', 'note'] as const;
	const first = untrack(() => preset);
	const start = untrack(() => first?.seat ?? activeSeat(lobby.s) ?? lobby.members[0].id);

	let open = $state(true);
	let key = $state<CostKey | null>(first?.key ?? null);
	let happen = $state<(typeof HAPPEN)[number] | null>(null);
	let seat = $state(start);
	let task = $state<string | undefined>(first?.task);
	let target = $state<Ref | null>(first?.target ?? null);
	let other = $state<Ref | null>(first?.other ?? null);
	let name = $state('');
	let kind = $state('');
	let epithet = $state('');
	let where = $state('');
	let story = $state('');
	/** Only if the group has agreed on another price. */
	let paid = $state<number | null>(null);

	const by = $derived(s.seats[seat]);
	/** Whether there is anything this power could be about. */
	const can = (k: CostKey) => !TARGETS[k] || LOOSE.includes(k) || targets(s, k).length > 0;
	const price = $derived(key ? (paid ?? priceOf(s, key)) : 0);
	const left = $derived(by.power - price);
	const loose = $derived(!!key && LOOSE.includes(key));
	/** What is one's own comes first. */
	const items = $derived(
		key
			? targets(s, key, task)
					.filter((x) => !['war', 'peace', 'alliance'].includes(task ?? '') || partners(s, x.id, task!).length)
					.toSorted((a, b) => Number(b.by.includes(seat)) - Number(a.by.includes(seat)))
			: []
	);
	const rivals = $derived(
		target?.t === 'race' && ['war', 'peace', 'alliance'].includes(task ?? '') ? partners(s, target.id, task!) : null
	);
	const inList = (list: Ref[], x: Ref | null) => !!x && list.some((y) => y.t === x.t && y.id === x.id);
	// A choice that no longer fits falls away, and a single one is made at once.
	$effect(() => {
		if (target && !inList(items, target)) target = null;
		if (!target && items.length === 1 && !loose) target = { t: items[0].t, id: items[0].id };
	});
	$effect(() => {
		if (!rivals) other = null;
		else if (!inList(rivals, other)) other = rivals.length === 1 ? { t: 'race', id: rivals[0].id } : null;
	});

	const naming = $derived(!!key && named(key, task));
	const NAMES: Partial<Record<CostKey, NameKind>> = {
		createRace: 'people',
		createSubrace: 'people',
		createOrder: 'order',
		createAvatar: 'person'
	};
	const nameKind = $derived.by((): NameKind | null => {
		if (task === 'artifact') return 'artifact';
		if (task === 'city') return 'place';
		if (task === 'army') return 'army';
		return key ? (NAMES[key] ?? null) : null;
	});
	const race = $derived(
		target?.t === 'race' ? target.id : target?.t === 'city' ? (s.cities[target.id]?.race ?? null) : null
	);
	/** A title of one's own, for things that need none. */
	const title = $derived(
		key === 'shapeLand'
			? 'paper_land'
			: key === 'event' || key === 'catastrophe'
				? 'paper_what'
				: task === 'build'
					? 'paper_building'
					: ''
	);
	const choices = $derived.by((): [string, readonly string[]] | null => {
		if (task === 'build') return ['building', buildings];
		if (task === 'artifact') return ['artifact', artifactKinds];
		if (key === 'shapeLand') return ['terrain', terrains];
		if (key === 'shapeClimate') return ['climate', climates];
		if (key === 'createOrder') return ['order', orderKinds];
		if (key === 'createAvatar') return ['form', forms];
		return null;
	});
	/** A people can be of a known kind or of any other. */
	const folk = $derived(key === 'createRace' ? kinds.map((k) => [k, t(`kind_${k}`)] as const) : []);
	const kindSent = $derived(
		key === 'createRace' ? (folk.find(([, x]) => x.toLowerCase() === kind.trim().toLowerCase())?.[0] ?? kind) : kind
	);
	const ready = $derived(
		!!key &&
			(!TASKS[key] || !!task) &&
			(!TARGETS[key] || loose || !!target) &&
			(!rivals || !!other) &&
			(!naming || !!name.trim()) &&
			(task !== 'build' || !!kind || !!name.trim())
	);

	function begin(k: CostKey) {
		key = k;
		task = TASKS[k]?.[0];
		target = other = null;
		name = kind = '';
	}
	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!key || !ready) return;
		const deed = { key, seat, task, target, other, name, kind: kindSent, epithet, where, story };
		if ((await lobby.run({ do: 'deed', ...deed, ...(paid === null ? {} : { paid }) })).ok) open = false;
	}
</script>

<Modal
	bind:open
	wide
	title={happen ? t(`paper_do_${happen}`) : key ? `${t(`power_${key}`)} · ${by.name}` : t('paper_deed_title')}
	{onclose}
>
	{#if happen}<PaperHappen what={happen} onback={() => (happen = null)} ondone={() => (open = false)} />
	{:else if !key}
		<div class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
			{#each GROUPS as [g, keys] (g)}
				<section>
					<h3 class="mb-1.5 flex items-center gap-2"><Icon name={g} />{t(`group_${g}`)}</h3>
					<ul class="space-y-1.5">
						{#each keys as k (k)}<li>
								<button
									type="button"
									class="btn w-full !justify-between text-left"
									disabled={!can(k)}
									title={t(`tip_${k}`)}
									onclick={() => begin(k)}
								>
									<span>{t(`power_${k}`)}</span>
									<span class={priceOf(s, k) > by.power ? 'text-muted' : ''}><Points n={priceOf(s, k)} column /></span>
								</button>
							</li>{/each}
					</ul>
				</section>
			{/each}
			<section>
				<h3 class="mb-1.5 flex items-center gap-2"><Icon name="history" />{t('paper_free')}</h3>
				<ul class="space-y-1.5">
					{#each HAPPEN as k (k)}<li>
							<button type="button" class="btn w-full !justify-start text-left" onclick={() => (happen = k)}>
								{t(`paper_do_${k}`)}
							</button>
						</li>{/each}
				</ul>
			</section>
		</div>
	{:else}
		<form id="{id}f" class="space-y-4" onsubmit={save}>
			<button type="button" class="btn small" onclick={() => (key = null)}>
				<Icon name="left" size={16} />{t('paper_other')}
			</button>
			{#if TASKS[key]}
				<div class="flex flex-wrap gap-1.5" role="group" aria-label={t(`power_${key}`)}>
					{#each TASKS[key]! as x (x)}<button
							type="button"
							class="btn"
							aria-pressed={task === x}
							onclick={() => ((task = x), (kind = name = ''))}
						>
							{t(`task_${key}_${x}`)}
						</button>{/each}
				</div>
			{/if}
			{#if TARGETS[key]}<ThingPick bind:value={target} {items} label={t('paper_target')} optional={loose} />{/if}
			{#if rivals}<ThingPick bind:value={other} items={rivals} label={t('paper_with')} />{/if}
			{#if nameKind}
				{#key nameKind + race}<NameField bind:value={name} kind={nameKind} {race} />{/key}
			{:else if naming || title}
				<label class="block">
					<span class="label">
						{t(title || 'paper_craft')}{#if !naming}<span class="text-muted font-normal">
								&nbsp;· {t('optional')}
							</span>{/if}
					</span>
					<input class="field" bind:value={name} maxlength="60" autocomplete="off" />
				</label>
			{/if}
			{#if key === 'createRace'}
				<label class="block">
					<span class="label">{t('kind_name')}<span class="text-muted font-normal">&nbsp;· {t('optional')}</span></span>
					<input class="field" bind:value={kind} maxlength="40" list="{id}k" autocomplete="off" />
				</label>
				<datalist id="{id}k">
					{#each folk as [k, x] (k)}<option value={x}></option>{/each}
				</datalist>
			{:else if choices}
				<label class="block">
					<span class="label">
						{t(key === 'createAvatar' ? 'form' : 'kind')}{#if task !== 'build'}<span class="text-muted font-normal">
								&nbsp;· {t('optional')}
							</span>{/if}
					</span>
					<select class="field" bind:value={kind}>
						<option value="">{t('paper_unsaid')}</option>
						{#each choices[1] as x (x)}<option value={x}>{t(`${choices[0]}_${x}`)}</option>{/each}
					</select>
				</label>
			{/if}
			<details>
				<summary>{t('paper_extra')}</summary>
				<div class="mt-3 space-y-4">
					<div class="flex flex-wrap gap-4">
						<label class="block">
							<span class="label">{t('player')}</span>
							<select class="field !w-auto" bind:value={seat}>
								{#each lobby.members as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
							</select>
						</label>
						<label class="block">
							<span class="label">{t('cost')}</span>
							<input
								type="number"
								class="field !w-24"
								min="0"
								max="999"
								value={price}
								onchange={(e) => (paid = e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
							/>
						</label>
					</div>
					{#if key === 'createAvatar'}<label class="block">
							<span class="label">{t('epithet')}</span>
							<input class="field" bind:value={epithet} maxlength="80" />
						</label>{/if}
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
		</form>
	{/if}
	{#snippet footer()}
		{#if key && !happen}
			<p class="mr-auto self-center {left < 0 ? 'text-bad font-semibold' : 'hint'}" role="status">
				{left < 0 ? t('paper_short', { n: -left }) : t('paper_left', { n: left })}
			</p>
			<button form="{id}f" class="btn main min-h-12 text-lg" disabled={!ready || lobby.busy}>
				<Icon name="check" />{t('paper_record')} · <Points n={price} />
			</button>
		{:else if !happen}
			<label class="mr-auto flex items-center gap-2">
				{t('player')}
				<select class="field !w-auto" bind:value={seat}>
					{#each lobby.members as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
				</select>
			</label>
			<strong class="self-center text-xl"><Points n={by.power} /></strong>
		{/if}
	{/snippet}
</Modal>
