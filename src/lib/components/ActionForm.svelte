<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { getTool } from '#lib/client/tool.svelte.ts';
	import { reject } from '#lib/content/chronicle.ts';
	import { signed } from '#lib/content/hex.ts';
	import {
		artifactKinds,
		buildings,
		callings,
		climates,
		forms,
		KINDS,
		kinds,
		landmarks,
		orderKinds,
		symbols,
		terrains,
		TIER,
		tiers,
		type Kind
	} from '#lib/engine/catalog.ts';
	import {
		alive,
		heirs,
		relicAt,
		areaSteps,
		cityAgent,
		cityAt,
		duration,
		find,
		followers,
		refill,
		enemiesAt,
		livingAvatars,
		marchInfo,
		raceAgent
	} from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { tile } from '#lib/map/sample.ts';
	import type { NameKind } from '#lib/names/index.ts';
	import { styleOf } from '#lib/names/index.ts';
	import { locale } from '#lib/i18n.ts';
	import { tip } from '#lib/client/tip.svelte.ts';
	import Badge from './Badge.svelte';
	import ConditionField from './ConditionField.svelte';
	import GodDetails from './GodDetails.svelte';
	import { godName } from '#lib/content/house.ts';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import NameField from './NameField.svelte';
	import QualityList from './QualityList.svelte';
	import Rich from './Rich.svelte';
	import StylePicker from './StylePicker.svelte';
	import ThingSelect from './ThingSelect.svelte';
	import TroopPicker from './TroopPicker.svelte';
	import { drills, guessDrill } from '#lib/engine/field.ts';
	import { points, refusal } from '#lib/client/points.ts';
	import Points from './Points.svelte';
	import Say from './Say.svelte';
	import Write from './Write.svelte';

	void symbols;
	const lobby = getLobby();
	const tool = getTool();
	const s = $derived(lobby.s);
	const me = $derived(lobby.me!);
	const a = $derived(tool.a);
	const key = $derived(tool.key!);
	const power = $derived(lobby.seat?.power ?? 0);
	const steps = $derived(areaSteps(s));
	const allowed = $derived(terrains.filter((x) => s.lands.terrains[x]));
	const weather = $derived(climates.filter((x) => s.lands.climates[x]));
	const avatars = $derived(livingAvatars(s));
	const stats = $derived(s.settings.rules.avatars);
	let picking = $state(false);
	let more = $state(false);

	/** Actions an avatar can perform as a great deed (D-14). */
	const deed = $derived(
		avatars.length > 0 &&
			(['commandCity', 'createOrder', 'commandOrder'].includes(key) ||
				(key === 'createRace' && s.settings.limits.avatarRace) ||
				(key === 'commandRace' && a.task === 'city') ||
				(['purify', 'corrupt'].includes(key) && tool.target.startsWith('city:')))
	);
	$effect(() => {
		if (!deed && a.by) a.by = '';
	});

	const tasks: Record<string, string[]> = {
		commandRace: ['city', 'settle', 'march', 'war', 'alliance', 'peace', 'reform', 'other'],
		commandCity: ['build', 'army', 'grow', 'artifact', 'reform', 'other'],
		commandOrder: ['march', 'move', 'other'],
		commandAvatar: ['move', 'lead', 'march', 'take', 'give', 'challenge', 'other'],
		event: ['other', 'align', 'mark', 'size', 'artifact']
	};
	const list = $derived(
		(tasks[key] ?? []).filter((x) => (x !== 'challenge' || stats) && (x !== 'size' || s.settings.rules.citySize))
	);
	const avatar = $derived(a.avatar ? s.avatars[a.avatar] : undefined);
	const army = $derived(a.army ? s.armies[a.army] : undefined);
	const race = $derived<string | null>(
		(key === 'createSubrace' ? a.parent : a.race) ||
			(a.city && s.cities[a.city]?.race) ||
			(a.order && s.orders[a.order]?.race) ||
			(tool.target.startsWith('race:') && tool.target.slice(5)) ||
			(tool.target.startsWith('city:') && s.cities[tool.target.slice(5)]?.race) ||
			null
	);
	const place = $derived(
		(a.city && s.cities[a.city]?.name) || (race && alive(s.cities).find((c) => c.race === race)?.name) || ''
	);
	const to = $derived(tool.mode === 'to' ? tool.hexes[0] : undefined);
	const march = $derived(army && to !== undefined ? marchInfo(s, army, to) : null);
	const foes = $derived(army && to !== undefined ? enemiesAt(s, me, army, to) : null);
	const hostile = $derived(!!foes && (foes.armies.length > 0 || !!foes.city));
	// Where enemies stand, attacking is the usual intention.
	let last = -1;
	$effect(() => {
		if (to !== undefined && to !== last) {
			last = to;
			if (a.task === 'march') a.attack = hostile;
		}
	});
	const rounds = $derived(tool.action ? duration(s, tool.action) : 0);
	const fail = $derived(tool.check && !tool.check.ok ? tool.check : null);
	const needsReason = $derived(fail?.code === 'needReason' || !!a.reason);
	const kindList = $derived(kinds.filter((k) => s.raceList.any || (s.raceList.kinds[k] ?? 'no') !== 'no'));
	const styleNow = $derived(
		a.style ||
			(a.kind && a.kind !== 'custom' ? KINDS[a.kind as Kind] : '') ||
			(a.parent && s.races[a.parent]?.style) ||
			'world'
	);
	$effect(() => {
		// The style of the race is stored with it, so it has to be part of the action.
		if ((key === 'createRace' || key === 'createSubrace') && !a.style && styleNow !== 'world') a.style = styleNow;
	});
	/** Cities and orders that can change together with their people. */
	const along = $derived(
		tool.target.startsWith('race:') ? followers(s, tool.target.slice(5)).map((r) => find(s, r).name as string) : []
	);
	/** Someone else lives here already, so a new people gets no city. */
	const crowded = $derived(tool.hexes.length > 0 && (!!s.map!.owner[tool.hexes[0]] || !!cityAt(s, tool.hexes[0])));
	/** Descendants of an old people keep its kind, and what is left of its name. */
	function descend(id: string) {
		const x = heirs(s).find((y) => y.id === id);
		Object.assign(a, { from: id, kind: x?.kind, style: x && x.style !== 'world' ? x.style : '', name: x?.now ?? '' });
	}
	/** The old name of the place where a city shall stand. */
	const oldTown = $derived(
		tool.hexes.length ? relicAt(s, tool.hexes[0]).find((x) => x.t === 'city' && x.fate !== 'gone')?.now : undefined
	);
	const pledges = $derived(Object.values(s.seats).filter((p) => p.pledge?.to === me && !p.removed));
	const inside = $derived.by(() => {
		if (key !== 'catastrophe') return [];
		const on = new Set(tool.hexes);
		return [
			...alive(s.cities)
				.filter((x) => on.has(x.hex))
				.map((x) => ({ t: 'city', x })),
			...alive(s.armies)
				.filter((x) => on.has(x.hex))
				.map((x) => ({ t: 'army', x })),
			...alive(s.orders)
				.filter((x) => on.has(x.hex))
				.map((x) => ({ t: 'order', x })),
			...avatars.filter((x) => on.has(x.hex)).map((x) => ({ t: 'avatar', x })),
			...alive(s.races)
				.filter((x) => tool.hexes.some((h) => s.map!.owner[h] === x.id))
				.map((x) => ({ t: 'race', x }))
		] as { t: string; x: any }[];
	});
	const hit = (h: any) =>
		h ? (h.erase ? 'erase' : h.ruin ? 'ruin' : h.advance !== undefined ? `advance${h.advance}` : 'harm') : '';
	function setHit(k: string, id: string, v: string) {
		const rest = (a.hits ?? []).filter((h: any) => h.id !== id);
		if (!v) return void (a.hits = rest);
		a.hits = [
			...rest,
			{
				t: k,
				id,
				...(v === 'erase'
					? { erase: true }
					: v === 'ruin'
						? { ruin: true }
						: v.startsWith('advance')
							? { advance: Number(v.slice(7)) }
							: {})
			}
		];
	}
	const hint = $derived.by(() => {
		switch (tool.mode) {
			case 'area':
				return t(tool.free ? 'pick_free' : 'pick_area', { n: tool.size });
			case 'path':
				return t('pick_path');
			case 'hex':
				return t(key === 'createOrder' || key === 'resurrect' ? 'pick_optional' : 'pick_hex');
			case 'to':
				return t('pick_to');
			case 'thing':
				return t('pick_thing');
		}
		return '';
	});
	const costs = $derived(
		tool.items.map((i): [string, string] => [
			t(`cost_${i.key}`, i.params ?? {}) === `cost_${i.key}` ? t(`power_${i.key}`) : t(`cost_${i.key}`, i.params ?? {}),
			signed(i.value)
		])
	);
</script>

{#snippet pick(field: string, label: string, values: readonly string[], prefix: string)}
	<label class="block">
		<span class="label">{label}</span>
		<select class="field" bind:value={a[field]}>
			{#each values as v (v)}<option value={v}>{t(`${prefix}_${v}`)}</option>{/each}
		</select>
	</label>
{/snippet}
{#snippet choose(field: string, label: string, values: [unknown, string][])}
	<fieldset>
		<legend class="label">{label}</legend>
		<div class="flex flex-wrap gap-1.5">
			{#each values as [v, text] (v)}<button
					type="button"
					class="btn small"
					aria-pressed={a[field] === v}
					onclick={() => (a[field] = v)}
				>
					{text}
				</button>{/each}
		</div>
	</fieldset>
{/snippet}
{#snippet naming(kind: NameKind, optional = false, label = '')}
	{#key `${key}${a.task}${kind}`}<NameField
			bind:value={a.name}
			{kind}
			{race}
			{place}
			{optional}
			{label}
			style={key === 'createRace' || key === 'createSubrace' ? styleNow : ''}
			plain={key === 'createRace' || key === 'createSubrace'}
			gender={a.gender ?? 'any'}
		/>{/key}
{/snippet}
{#snippet artifact()}
	{@render naming('artifact')}
	{@render pick('artifactKind', t('kind'), artifactKinds, 'artifact')}
	{#if stats}
		{@render choose('bonus', t('artifact_bonus'), [
			[1, '+1'],
			[-1, `−1 ${t('artifact_curse')}`]
		])}
		<div><span class="label">{t('when')}</span><ConditionField bind:value={a.when} lead={false} /></div>
	{/if}
{/snippet}

<form
	class="flex h-full min-h-0 flex-col"
	onsubmit={(e) => {
		e.preventDefault();
		if (!fail) tool.confirm();
	}}
>
	<header class="flex items-center gap-2 px-3 pt-3">
		<button type="button" class="btn icon small" aria-label={t('back')} onclick={() => tool.stop()}>
			<Icon name="left" />
		</button>
		<h2 class="flex-1">{t(`power_${key}`)}</h2>
	</header>
	<div class="min-h-0 flex-1 space-y-4 scroll-y p-3">
		<p class="hint"><Rich text={t(`tip_${key}`)} skip={key} /></p>

		{#if key === 'shapeLand'}
			{@render choose('what', t('what'), [
				['terrain', t('terrain')],
				['river', t('river')],
				['landmark', t('landmark')]
			])}
			{#if a.what === 'terrain'}
				<div class="grid grid-cols-3 gap-1.5" role="group" aria-label={t('terrain')}>
					{#each allowed as x (x)}
						<button
							type="button"
							class="btn !flex-col !gap-0 !p-1 text-center text-xs leading-tight"
							aria-pressed={a.terrain === x}
							onclick={() => (a.terrain = x)}
						>
							<img src={tile(x, prefs.look)} alt="" class="size-10" /><span class="w-full hyphens-auto break-words">
								{t(`terrain_${x}`)}
							</span>
						</button>
					{/each}
				</div>
			{:else if a.what === 'river'}
				<label class="block">
					<span class="label">{t('river_extend')}</span>
					<select class="field" bind:value={a.extend}>
						<option value="">{t('river_new')}</option>
						{#each Object.values(s.map!.rivers) as r (r.id)}<option value={r.id}>
								{r.name || t('river_unnamed', { n: r.id })}
							</option>{/each}
					</select>
				</label>
				{#if !a.extend}{@render naming('river', true)}{/if}
			{:else}
				{@render pick('landmark', t('kind'), landmarks, 'landmark')}
				{@render naming('land')}
			{/if}
		{:else if key === 'shapeClimate'}
			{@render choose(
				'climate',
				t('climate'),
				weather.map((x) => [x, t(`climate_${x}`)])
			)}
		{:else if key === 'createRace' || key === 'createSubrace'}
			{#if key === 'createRace' && !a.by && heirs(s).length}
				<label class="block">
					<span class="label">{t('old_heir')}</span>
					<select class="field" value={a.from ?? ''} onchange={(e) => descend(e.currentTarget.value)}>
						<option value="">{t('old_heir_none')}</option>
						{#each heirs(s) as x (x.id)}<option value={x.id}>
								{t('old_heir_of', { name: x.name })} ({x.kind === 'custom' ? x.custom : t(`kind_${x.kind}`)})
							</option>{/each}
					</select>
				</label>
				<p class="hint">{t('old_heir_note', { n: s.settings.extra.heir ?? 2 })}</p>
			{/if}
			{#if key === 'createRace' && a.from}{:else if key === 'createRace'}
				<label class="block">
					<span class="label">{t('kind')}</span>
					<select class="field" bind:value={a.kind} onchange={() => (a.style = '')}>
						<option value={undefined}>{t('choose')}</option>
						{#each kindList as k (k)}<option value={k}>
								{t(`kind_${k}`)}{!s.raceList.any && s.raceList.kinds[k] === 'extra'
									? ` (+${s.settings.extra.markup} %)`
									: ''}
							</option>{/each}
						{#if s.raceList.any || s.settings.races.custom}<option value="custom">{t('kind_custom')}</option>{/if}
					</select>
				</label>
				{#if a.kind === 'custom'}<label class="block">
						<span class="label">{t('kind_name')}</span><input class="field" bind:value={a.custom} maxlength="40" />
					</label>{/if}
			{:else}
				<ThingSelect bind:value={a.parent} types={['race']} label={t('parent')} onchange={() => (a.style = '')} />
			{/if}
			<p>
				{t('names_style')}: <strong>{styleOf(styleNow)?.name[locale()] ?? t('style_world')}</strong>
				<button type="button" class="btn small ml-1" onclick={() => (picking = true)}>{t('change')}</button>
			</p>
			{@render naming('people')}
			{#if key === 'createRace' && s.settings.rules.firstCity}
				{#if crowded}<p class="hint">{t('first_city_none')}</p>
				{:else}<NameField
						bind:value={a.city}
						kind="place"
						style={styleNow}
						label={t('first_city')}
						optional
						plain
					/>{/if}
			{/if}
			{@render choose('align', t('alignment'), [
				[-1, t('towards_chaotic')],
				[0, t('neutral')],
				[1, t('towards_lawful')]
			])}
			{#if pledges.length}
				<fieldset>
					<legend class="label">{t('pool')}</legend>
					{#each pledges as p (p.id)}
						<label class="flex min-h-8 items-center gap-2">
							<input
								type="checkbox"
								class="accent-accent size-4"
								bind:checked={() => !!a.pool?.[p.id], (v) => (a.pool = { ...a.pool, [p.id]: v })}
							/><Badge seat={p} size={20} />{p.name}: <Points n={p.pledge!.amount} />
						</label>
					{/each}
					<p class="hint">{t('pool_note')}</p>
				</fieldset>
			{/if}
		{:else if key === 'commandCity'}
			<ThingSelect
				bind:value={a.city}
				types={['city']}
				label={t('city')}
				filter={(c) => !!a.by || !s.settings.need.city || !!cityAgent(s, me, c)}
			/>
		{:else if key === 'createOrder'}
			<ThingSelect bind:value={a.race} types={['race']} label={t('race')} />
			<ThingSelect
				bind:value={a.city}
				types={['city']}
				label={t('seat_city')}
				none={t('seat_free')}
				filter={(c) => c.race === a.race}
			/>
			{@render pick('kind', t('kind'), orderKinds, 'order')}
			{@render naming('order')}
			<label class="flex items-center gap-2">
				<input type="checkbox" class="accent-accent size-4" bind:checked={a.religious} />{t('religious')}
				<button type="button" class="term" {@attach tip(t('religious_note'), true)}>
					<Icon name="info" size={16} label={t('explain')} />
				</button>
			</label>
		{:else if key === 'commandOrder'}
			<ThingSelect bind:value={a.order} types={['order']} label={t('order')} />
		{:else if key === 'createAvatar'}
			{@render choose('gender', t('name_kind'), [
				['f', t('gender_f')],
				['m', t('gender_m')],
				['any', t('gender_any')]
			])}
			<ThingSelect bind:value={a.race} types={['race']} label={t('race')} none={t('none')} />
			{@render naming('person')}
			<NameField bind:value={a.epithet} kind="epithet" gender={a.gender ?? 'any'} label={t('epithet')} optional />
			{@render choose('align', t('alignment'), [
				[-2, t('chaotic')],
				[0, t('neutral')],
				[2, t('lawful')]
			])}
			{@render pick('form', t('form'), forms, 'form')}
			{@render pick('calling', t('calling'), callings, 'calling')}
			<ThingSelect bind:value={a.order} types={['order']} label={t('order')} none={t('none')} />
			{#if stats}
				{@render choose(
					'tier',
					t('tier'),
					tiers.map((x) => [x, `${t(`tier_${x}`)} · ${t('level_n', { n: TIER[x].level })}`])
				)}
				<p class="hint">{t(`tier_${a.tier}_s`)}</p>
				<QualityList bind:list={a.strengths} kind="strength" max={TIER[a.tier as 'heroic'].strengths} />
				<QualityList bind:list={a.weaknesses} kind="weakness" max={4} min={TIER[a.tier as 'heroic'].weaknesses} />
			{/if}
		{:else if key === 'commandAvatar'}
			<ThingSelect bind:value={a.avatar} types={['avatar']} label={t('avatar')} filter={(v) => v.alive} />
		{:else if key === 'resurrect'}
			<ThingSelect
				bind:value={a.avatar}
				types={['avatar']}
				label={t('avatar')}
				filter={(v) => !v.alive && v.by === me}
			/>
		{:else if key === 'commandRace'}
			<ThingSelect
				bind:value={a.race}
				types={['race']}
				label={t('race')}
				filter={(r) => !!a.by || !s.settings.need.race || !!raceAgent(s, me, r.id)}
			/>
		{:else if key === 'purify' || key === 'corrupt'}
			<ThingSelect
				bind:value={tool.target}
				types={['race', 'city', 'order', 'army', 'avatar']}
				label={t('target')}
				filter={(x, k) => k !== 'avatar' || x.alive}
			/>
			{#if s.settings.rules.wholePeople && along.length}
				<label class="flex items-start gap-2">
					<input type="checkbox" class="accent-accent mt-1 size-4 shrink-0" bind:checked={a.whole} />
					<span>
						{t('align_whole', { n: along.length })}
						<span class="hint block">{along.join(', ')}</span>
					</span>
				</label>
			{/if}
		{:else if key === 'advance'}
			<ThingSelect bind:value={tool.target} types={['race', 'city']} label={t('target')} />
			{@render naming(a.sea ? 'ships' : a.military ? 'war' : 'advance', false, t('advance_name'))}
			<label class="flex items-center gap-2">
				<input type="checkbox" class="accent-accent size-4" bind:checked={a.military} />{t('advance_military')}
			</label>
			{#if a.military && s.settings.rules.orders}
				{@const guess = guessDrill(a.name ?? '')}
				<label class="block">
					<span class="label">{t('drill')}</span>
					<select class="field" bind:value={a.drill}>
						<option value={undefined}>
							{guess ? t('drill_guess', { name: t(`drill_${guess}`) }) : t('drill_auto')}
						</option>
						{#each drills as x (x)}<option value={x}>{t(`drill_${x}`)}</option>{/each}
					</select>
				</label>
			{/if}
			<label class="flex items-center gap-2">
				<input type="checkbox" class="accent-accent size-4" bind:checked={a.sea} />{t('advance_sea')}
			</label>
			<label class="block">
				<span class="label">{t('advance_terrain')}</span>
				<select class="field" bind:value={a.terrain}>
					<option value="">{t('none')}</option>{#each terrains as x (x)}<option value={x}>
							{t(`terrain_${x}`)}
						</option>{/each}
				</select>
			</label>
		{:else if key === 'event'}
			<ThingSelect
				bind:value={tool.target}
				types={['race', 'city', 'order', 'avatar']}
				label={t('target')}
				filter={(x, k) => k !== 'avatar' || x.alive}
			/>
		{:else if key === 'catastrophe'}
			{@render naming('disaster')}
			<label class="block">
				<span class="label">{t('new_terrain')}</span>
				<select class="field" bind:value={a.terrain}>
					<option value="">{t('unchanged')}</option>{#each allowed as x (x)}<option value={x}>
							{t(`terrain_${x}`)}
						</option>{/each}
				</select>
			</label>
			<label class="block">
				<span class="label">{t('new_climate')}</span>
				<select class="field" bind:value={a.climate}>
					<option value="">{t('unchanged')}</option>{#each weather as x (x)}<option value={x}>
							{t(`climate_${x}`)}
						</option>{/each}
				</select>
			</label>
			{#if inside.length}
				<fieldset>
					<legend class="label">{t('hits')}</legend>
					{#each inside as { t: k, x } (x.id)}
						<label class="mb-1.5 flex items-center gap-2">
							<span class="min-w-0 flex-1 truncate">{x.name}</span>
							<select
								class="field !w-44"
								value={hit((a.hits ?? []).find((h: any) => h.id === x.id))}
								onchange={(e) => setHit(k, x.id, e.currentTarget.value)}
							>
								<option value="">{t('hit_spare')}</option>
								<option value="harm">{t(`hit_harm_${k}`)}</option>
								{#if k === 'city'}<option value="ruin">{t('hit_ruin_do')}</option>{/if}
								{#each x.advances ?? [] as v, i (i)}<option value="advance{i}">
										{t('hit_advance_do', { name: v.name })}
									</option>{/each}
								{#if k !== 'avatar'}<option value="erase">{t('hit_erase_do')}</option>{/if}
							</select>
						</label>
					{/each}
				</fieldset>
			{/if}
		{/if}

		{#if list.length}
			<fieldset>
				<legend class="label">{t('task')}</legend>
				<div class="flex flex-wrap gap-1.5">
					{#each list as x (x)}<button
							type="button"
							class="btn small"
							aria-pressed={a.task === x}
							onclick={() => ((a.task = x), (a.name = ''), (tool.hexes = []))}
						>
							{t(`task_${key}_${x}`)}
						</button>{/each}
				</div>
			</fieldset>
			{#if a.task === 'city'}
				{@render naming('place')}
				{#if oldTown}<button
						type="button"
						class="chip"
						aria-pressed={a.name === oldTown}
						onclick={() => (a.name = oldTown)}
					>
						{t('old_town', { name: oldTown })}
					</button>{/if}
			{/if}
			{#if a.task === 'war' || a.task === 'alliance' || a.task === 'peace'}
				<ThingSelect
					bind:value={a.other}
					types={['race']}
					label={t('other_race')}
					filter={(r) => r.id !== a.race && (a.task !== 'peace' || !!s.races[a.race]?.relations[r.id])}
				/>
			{/if}
			{#if a.task === 'march'}
				<ThingSelect
					bind:value={a.army}
					types={['army']}
					label={t('army')}
					filter={(m) =>
						m.state === 'ready' &&
						(key === 'commandAvatar'
							? m.leader === a.avatar
							: m.race === (key === 'commandOrder' ? s.orders[a.order]?.race : a.race))}
				/>
				{@render choose('attack', t('march_how'), [
					[false, t('march_move')],
					[true, t('march_attack')]
				])}
				{#if march}
					<p class="hint">
						{t('march_far', { n: march.far })}{march.extra ? ` · ${t('march_extra', { n: march.extra })}` : ''}
					</p>
				{/if}
				{#if foes?.armies.length || foes?.city}<p class="hint">
						{t('march_foes', {
							names: [...foes.armies.map((m) => m.name), foes.city?.name].filter(Boolean).join(', ')
						})}
					</p>{/if}
			{/if}
			{#if a.task === 'reform'}<ThingSelect
					bind:value={a.army}
					types={['army']}
					label={t('army')}
					filter={(m) =>
						(m.state === 'scattered' || (s.settings.rules.orders && !!refill(s, m))) &&
						(key === 'commandRace' ? m.race === a.race : m.home === a.city || m.race === s.cities[a.city]?.race)}
				/>{/if}
			{#if a.task === 'build'}
				{@render pick('building', t('kind'), buildings, 'building')}
				{@render naming(a.building === 'wonder' ? 'wonder' : 'building', a.building !== 'other')}
			{/if}
			{#if a.task === 'army'}
				{@render naming('army')}
				{#if s.settings.rules.orders && s.cities[a.city]?.level > 0}
					<TroopPicker bind:value={a.troops} city={s.cities[a.city]} />
				{/if}
			{/if}
			{#if a.task === 'grow' && a.city}<p class="hint">
					{t('grow_note', { level: t(`size_${Math.min(4, (s.cities[a.city]?.level ?? 0) + 1)}`) })}
				</p>{/if}
			{#if a.task === 'artifact'}{@render artifact()}{/if}
			{#if a.task === 'lead'}<ThingSelect
					bind:value={a.army}
					types={['army']}
					label={t('army')}
					none={t('lead_none')}
				/>{/if}
			{#if a.task === 'take'}<ThingSelect
					bind:value={a.artifact}
					types={['artifact']}
					label={t('artifact')}
					filter={(x) => x.place.id !== a.avatar}
				/>{/if}
			{#if a.task === 'give'}<ThingSelect
					bind:value={a.artifact}
					types={['artifact']}
					label={t('artifact')}
					filter={(x) => x.place.t === 'avatar' && x.place.id === a.avatar}
				/>{/if}
			{#if a.task === 'challenge'}<ThingSelect
					bind:value={a.foe}
					types={['avatar']}
					label={t('foe')}
					filter={(v) => v.alive && v.id !== a.avatar}
				/>{/if}
			{#if a.task === 'align' || a.task === 'size'}{@render choose(
					'dir',
					t('direction'),
					a.task === 'align'
						? [
								[1, t('towards_lawful')],
								[-1, t('towards_chaotic')]
							]
						: [
								[1, t('grows')],
								[-1, t('shrinks')]
							]
				)}{/if}
			{#if a.task === 'mark'}
				{@render choose('good', t('what'), [
					[true, t('boon')],
					[false, t('bane')]
				])}
				<label class="block">
					<span class="label">{t('name')}</span><input
						class="field"
						bind:value={a.name}
						maxlength="60"
						placeholder={t(a.good ? 'boon_eg' : 'bane_eg')}
					/>
				</label>
			{/if}
		{/if}

		{#if tool.mode === 'area' && key !== 'commandRace' && steps.length > 1}
			<fieldset>
				<legend class="label">{t('area')}</legend>
				<div class="flex flex-wrap gap-1.5">
					{#each steps as x (x.size)}<button
							type="button"
							class="btn small"
							aria-pressed={tool.size === x.size}
							onclick={() => ((tool.size = x.size), (tool.hexes = []))}
						>
							{t('hexes_n', { n: x.size })}{x.factor > 1 ? ` · ×${x.factor}` : ''}
						</button>{/each}
				</div>
			</fieldset>
		{/if}
		{#if tool.mode === 'area'}
			<label class="flex items-center gap-2">
				<input
					type="checkbox"
					class="accent-accent size-4"
					bind:checked={tool.free}
					onchange={() => (tool.hexes = [])}
				/>{t('area_free')}
			</label>
		{/if}
		{#if hint}<p class="flex gap-2 text-sm"><Icon name="place" />{hint}</p>{/if}
		{#if tool.count}<p class="text-sm font-semibold tabular-nums">
				{t('picked', { n: tool.count.n, max: tool.count.max })}
			</p>{/if}
		{#if deed}
			<label class="block">
				<span class="label">{t('performed_by')}</span>
				<select class="field" bind:value={a.by}>
					<option value="">{t('performed_self')}</option>
					{#each avatars as v (v.id)}<option value={v.id}>
							{v.name}{v.by !== me ? ` (${s.seats[v.by]?.name})` : ''}
						</option>{/each}
				</select>
			</label>
			{#if a.by}<p class="hint">{t('deed_note')}</p>{/if}
		{/if}
		{#if needsReason}
			<label class="block">
				<span class="label">{fail?.code === 'needReason' ? reject('needReason', fail.params) : t('reason')}</span><input
					class="field"
					bind:value={a.reason}
					maxlength="200"
					placeholder={t('reason_eg')}
				/>
			</label>
		{/if}
		{#if a.task === 'other'}
			<div>
				<span class="label" aria-hidden="true">{t('story_what')}</span>
				<Write bind:value={a.story} max={2000} label={t('story_what')} placeholder={t('story_eg')} hint />
			</div>
		{:else}
			<details bind:open={more}>
				<summary class="text-sm">{t('story_add')}</summary>
				<Write class="mt-1.5" bind:value={a.story} max={2000} label={t('story')} placeholder={t('story_eg')} hint />
			</details>
		{/if}
		{#if s.gods}<GodDetails />{/if}
		{#if avatar && key === 'commandAvatar' && avatar.by !== me}<p class="hint">
				{t('foreign_note', { name: s.seats[avatar.by]?.name ?? '' })}
			</p>{/if}
	</div>
	<footer class="border-line space-y-2 border-t p-3">
		{#if tool.feeds.length && s.gods}<p class="hint flex gap-1.5">
				<Icon name="god" size={16} />{t('god_feeds', {
					names: tool.feeds.map((i) => godName(s.gods!.age, i)).join(', ')
				})}
			</p>{/if}
		<table class="w-full text-sm">
			<tbody>
				{#if costs.length > 1}{#each costs as [name, v], i (i)}<tr>
							<td>{name}</td><td class="text-right tabular-nums">{v}</td>
						</tr>{/each}{/if}
				<tr class="text-base font-semibold">
					<td>{t('cost')}</td><td class="text-right tabular-nums">
						<Say text={t('cost_of', { price: points(tool.price), power })} />
					</td>
				</tr>
			</tbody>
		</table>
		{#if rounds > 0}<p class="hint flex gap-1.5">
				<Icon name="clock" size={16} />{t(rounds === 1 ? 'takes_round' : 'takes_rounds', {
					n: rounds,
					years: (rounds * s.settings.ages.years[s.age]).toLocaleString(locale())
				})}
			</p>{/if}
		{#if fail}<p class="hint" role="status"><Say text={reject(fail.code, refusal(fail.code, fail.params))} /></p>{/if}
		<button class="btn main w-full" disabled={!!fail || lobby.busy}>
			<Icon name="check" />{t(tool.action?.attack ? 'confirm_attack' : 'confirm')}
		</button>
	</footer>
</form>
{#if picking}
	<Modal bind:open={picking} title={t('names_style')} wide>
		<StylePicker value={styleNow} mixed={false} world onpick={(x) => ((a.style = x), (picking = false))} />
	</Modal>
{/if}
