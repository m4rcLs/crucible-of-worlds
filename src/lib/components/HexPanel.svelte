<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { getMapView } from '#lib/client/map.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { getTool } from '#lib/client/tool.svelte.ts';
	import { sentence } from '#lib/content/chronicle.ts';
	import { coordinate, mood } from '#lib/content/hex.ts';
	import { stories, tales, touches } from '#lib/content/lore.ts';
	import { has, TERRAINS } from '#lib/engine/catalog.ts';
	import { alive, carried, livingAvatars, nameless, refill, relicAt, troopsOf, type Ref } from '#lib/engine/index.ts';
	import { troopList } from '#lib/content/war.ts';
	import { t } from '#lib/i18n.ts';
	import { raceColor } from '#lib/colors.ts';
	import { tile } from '#lib/map/sample.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import NameField from './NameField.svelte';
	import Picture from './Picture.svelte';
	import Tale from './Tale.svelte';
	import Term from './Term.svelte';

	/** Everything about one hex as text, and what can be done here. */
	let { hex, onclose, onplace }: { hex: number; onclose?: () => void; onplace?: (hex: number) => void } = $props();
	const lobby = getLobby();
	const tool = getTool();
	const view = getMapView();
	const s = $derived(lobby.s);
	const m = $derived(s.map!);
	const terrain = $derived(m.terrain[hex]);
	const cities = $derived(alive(s.cities).filter((c) => c.hex === hex));
	const armies = $derived(alive(s.armies).filter((x) => x.hex === hex));
	const orders = $derived(alive(s.orders).filter((x) => x.hex === hex));
	const avatars = $derived(livingAvatars(s).filter((x) => x.hex === hex));
	const artifacts = $derived(alive(s.artifacts).filter((x) => x.place.t === 'hex' && x.place.id === hex));
	const places = $derived(Object.values(m.places).filter((p) => p.hexes.includes(hex)));
	const rivers = $derived(Object.values(m.rivers).filter((r) => r.hexes.includes(hex)));
	const race = $derived(m.owner[hex] ? s.races[m.owner[hex]!] : undefined);
	/** What belongs to the people of this place, to go there. */
	const folk = $derived(
		race
			? ([
					['cities', 'city', alive(s.cities).filter((x) => x.race === race.id)],
					['armies', 'army', alive(s.armies).filter((x) => x.race === race.id)],
					['orders', 'order', alive(s.orders).filter((x) => x.race === race.id)]
				] as const)
			: []
	);
	const go = (h: number) => (onplace ? onplace(h) : view()?.centre(h, true));
	const history = $derived(
		lobby.log
			.filter((e) => e.seq >= s.startSeq && !e.data.quiet && e.type !== 'story' && touches(e, hex))
			.toReversed()
			.slice(0, 25)
	);
	const told = $derived(stories(lobby.log));
	/** What was told about this place, latest first. */
	const lines = $derived(
		lobby.log
			.filter((e) => e.seq >= s.startSeq && !e.data.quiet && e.type !== 'story' && touches(e, hex))
			.map((e) => ({ e, list: tales(e, told) }))
			.filter((x) => x.list.length)
			.toReversed()
	);
	let every = $state(false);
	const traits = $derived(TERRAINS[terrain] as readonly string[] | undefined);
	const rules = $derived(s.settings.rules);
	const defence = $derived(
		terrain
			? [
					has(terrain, 'high') && t('mod_high'),
					rules.cover && has(terrain, 'cover') && t('mod_cover'),
					cities.some((c) => c.buildings.some((b) => b.kind === 'wall')) && t('mod_wall')
				].filter(Boolean)
			: []
	);
	let naming = $state<{
		id?: string;
		river?: string;
		hexes?: number[];
		kind: 'land' | 'sea' | 'mountains' | 'forest' | 'desert' | 'river';
		name: string;
	} | null>(null);
	const areaKind = $derived(
		has(terrain ?? 'grass', 'water')
			? 'sea'
			: has(terrain ?? 'grass', 'high')
				? 'mountains'
				: has(terrain ?? 'grass', 'cover')
					? 'forest'
					: has(terrain ?? 'grass', 'barren')
						? 'desert'
						: 'land'
	) as 'land';
	function region() {
		naming = { hexes: nameless(m, hex), kind: areaKind, name: '' };
	}
	async function save() {
		if (!naming) return;
		const { id, river, hexes, name } = naming;
		if ((await lobby.run({ do: 'place', id, river, hexes, name })).ok) naming = null;
	}
	const start = (key: string, a: Record<string, any>, target = '') => tool.start(key, a, target);
	const ref = (link: string) => {
		const [t, id] = link.split('#')[1].split(':');
		return { t, id } as Ref;
	};
	const lore = (k: string, id: string) => `/l/${lobby.id}/world#${k}:${id}`;
</script>

{#snippet head(icon: string, by: string | null, name: string, link: string, sub: string)}
	<div class="flex items-start gap-2">
		{#if by}<Badge seat={s.seats[by]} size={22} />{/if}
		<Picture of={ref(link)} {name} size={48} quiet />
		<div class="min-w-0 flex-1">
			<a class="font-serif text-lg leading-tight font-semibold break-words" href={link}>{name}</a>
			<p class="hint flex items-center gap-1"><Icon name={icon} size={14} />{sub}</p>
		</div>
	</div>
{/snippet}

{#if hex < 0 || !terrain}
	<p class="hint p-4">{t('place_none')}</p>
{:else}
	<div class="space-y-4 p-3">
		<header class="flex items-center gap-3">
			<img src={tile(terrain, prefs.look)} alt="" class="size-16" />
			<div class="flex-1">
				<h2>{t(`terrain_${terrain}`)}</h2>
				<p class="hint">{t('hex')} {coordinate(m, hex)}</p>
			</div>
			<button
				type="button"
				class="btn icon small"
				aria-label={t('show_place')}
				title={t('show_place')}
				onclick={() => view()?.centre(hex, true)}
			>
				<Icon name="place" />
			</button>
			{#if onclose}<button type="button" class="btn icon small ghost" aria-label={t('close')} onclick={onclose}>
					<Icon name="close" />
				</button>{/if}
		</header>
		<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
			<dt class="text-muted"><Term id="climate" /></dt>
			<dd>{t(`climate_${m.climate[hex]}`)}</dd>
			<dt class="text-muted"><Term id="alignment" /></dt>
			<dd>{mood(m.align[hex])}</dd>
			<dt class="text-muted">{t('traits')}</dt>
			<dd>{traits?.map((x) => t(`trait_${x}`)).join(', ')}</dd>
			{#if race}<dt class="text-muted"><Term id="territory" /></dt>
				<dd class="flex items-center gap-1.5">
					<span class="size-3 rounded-full" style:background={raceColor(s, race.id)}></span><a
						href={lore('race', race.id)}
					>
						{race.name}
					</a>
				</dd>{/if}
			{#if defence.length}<dt class="text-muted">{t('defence')}</dt>
				<dd>{defence.map((x) => `+1 ${x}`).join(', ')}</dd>{/if}
			{#if m.shaped[hex]}<dt class="text-muted">{t('shaped_by')}</dt>
				<dd>{s.seats[m.shaped[hex]!]?.name}</dd>{/if}
		</dl>

		{#each relicAt(s, hex) as x (x.id)}
			<section class="well p-3 font-serif" aria-label={t('old')}>
				<p>{t(`became_${x.t}_${x.fate}_l`, { old: x.name, now: x.now })}</p>
				{#if x.fate === 'hidden'}<p class="hint mt-1 font-sans">
						{t('old_hoard', { n: (x.sites?.length ?? 0) - (x.sought?.length ?? 0) })}
					</p>{/if}
				<a class="text-sm" href="/l/{lobby.id}/world#before">{t('tab_before')}</a>
			</section>
		{/each}

		{#if race}
			<section class="well p-3" aria-label={t('race')} style:border-color={raceColor(s, race.id)}>
				{@render head(
					'race',
					race.creators[0] ?? null,
					race.name,
					lore('race', race.id),
					[
						race.kind === 'custom' ? race.custom : t(`kind_${race.kind}`),
						race.parent && s.races[race.parent] && t('people_of', { name: s.races[race.parent].name }),
						mood(race.align)
					]
						.filter(Boolean)
						.join(' · ')
				)}
				{#each folk as [key, icon, list] (key)}
					{#if list.length}
						<p class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
							<Icon name={icon} size={14} /><span class="text-muted">{t(key)}:</span>
							{#each list as x (x.id)}<button type="button" class="underline" onclick={() => go(x.hex)}>
									{x.name}
								</button>{/each}
						</p>
					{/if}
				{/each}
				{#if lobby.mine}
					<div class="mt-2 flex flex-wrap gap-1.5">
						<button type="button" class="btn small" onclick={() => start('commandRace', { race: race.id })}>
							{t('power_commandRace')}
						</button>
						<button type="button" class="btn small" onclick={() => start('advance', {}, `race:${race.id}`)}>
							{t('power_advance')}
						</button>
					</div>
				{/if}
			</section>
		{/if}

		{#if lines.length}
			<section aria-label={t('hex_stories')}>
				<h3 class="mb-1.5">{t('hex_stories')}</h3>
				<ul class="space-y-2.5">
					{#each every ? lines : lines.slice(0, 4) as { e, list } (e.seq)}<li>
							<p class="hint">{t('round_n', { n: e.round })}: {sentence(e, s)}</p>
							{#each list as x, n (n)}<Tale of={x} by />{/each}
						</li>{/each}
				</ul>
				{#if lines.length > 4 && !every}<button type="button" class="btn small mt-2" onclick={() => (every = true)}>
						{t('show_more')} ({lines.length - 4})
					</button>{/if}
			</section>
		{/if}

		{#each cities as c (c.id)}
			<section class="well p-3">
				{@render head(
					'city',
					c.by,
					c.name,
					lore('city', c.id),
					c.level
						? (rules.citySize ? t(`size_${c.level}`) : t('city')) + ` · ${s.races[c.race]?.name ?? ''}`
						: t('ruin')
				)}
				{#if c.buildings.length}<p class="mt-1.5 text-sm">
						{c.buildings.map((b) => b.name || t(`building_${b.kind}`)).join(', ')}
					</p>{/if}
				{#if c.advances.length}<p class="hint mt-1">{t('advances')}: {c.advances.map((v) => v.name).join(', ')}</p>{/if}
				{#if lobby.mine}
					<div class="mt-2 flex flex-wrap gap-1.5">
						<button type="button" class="btn small" onclick={() => start('commandCity', { city: c.id })}>
							{t('power_commandCity')}
						</button>
						<button type="button" class="btn small" onclick={() => start('advance', {}, `city:${c.id}`)}>
							{t('power_advance')}
						</button>
					</div>
				{/if}
			</section>
		{/each}
		{#each armies as x (x.id)}
			<section class="well p-3">
				{@render head(
					'army',
					x.by,
					x.name,
					lore('army', x.id),
					[
						t('army'),
						s.races[x.race]?.name,
						x.state === 'scattered' && t('army_scattered'),
						x.leader && t('led_by', { name: s.avatars[x.leader]?.name })
					]
						.filter(Boolean)
						.join(' · ')
				)}
				{#if rules.orders}<p class="hint mt-1">{troopList(troopsOf(s, x))}</p>{/if}
				{#if lobby.mine}
					<div class="mt-2 flex flex-wrap gap-1.5">
						{#if x.state === 'ready'}<button
								type="button"
								class="btn small"
								onclick={() => start('commandRace', { race: x.race, task: 'march', army: x.id })}
							>
								{t('task_commandRace_march')}
							</button>{/if}
						{#if x.state !== 'ready' || (rules.orders && refill(s, x))}<button
								type="button"
								class="btn small"
								onclick={() => start('commandRace', { race: x.race, task: 'reform', army: x.id })}
							>
								{t('task_commandRace_reform')}
							</button>{/if}
					</div>
				{/if}
			</section>
		{/each}
		{#each avatars as v (v.id)}
			<section class="well p-3">
				{@render head(
					'avatar',
					v.by,
					v.name + (v.epithet ? `, ${v.epithet}` : ''),
					lore('avatar', v.id),
					[
						t(`form_${v.form}`),
						t(`calling_${v.calling}`),
						rules.avatars && t('level_n', { n: v.level }),
						t(v.align <= -2 ? 'chaotic' : v.align >= 2 ? 'lawful' : 'neutral')
					]
						.filter(Boolean)
						.join(' · ')
				)}
				{#each carried(s, v.id) as x (x.id)}
					<p class="mt-1.5 flex items-center gap-2 text-sm">
						<Icon name="artifact" size={14} /><a class="flex-1" href={lore('artifact', x.id)}>{x.name}</a>
						{#if rules.avatars && v.by === lobby.me}<label class="flex items-center gap-1">
								<input
									type="checkbox"
									class="accent-accent"
									checked={x.equipped}
									onchange={(e) => lobby.run({ do: 'equip', artifact: x.id, on: e.currentTarget.checked })}
								/>{t('equipped')}
							</label>
						{:else if x.equipped}<span class="hint">{t('equipped')}</span>{/if}
					</p>
				{/each}
				{#if lobby.mine}<button
						type="button"
						class="btn small mt-2"
						onclick={() => start('commandAvatar', { avatar: v.id })}
					>
						{t('power_commandAvatar')}
					</button>{/if}
			</section>
		{/each}
		{#each orders as o (o.id)}
			<section class="well p-3">
				{@render head(
					'order',
					o.by,
					o.name,
					lore('order', o.id),
					`${t(`order_${o.kind}`)} · ${s.races[o.race]?.name ?? ''}`
				)}
				{#if lobby.mine}<button
						type="button"
						class="btn small mt-2"
						onclick={() => start('commandOrder', { order: o.id })}
					>
						{t('power_commandOrder')}
					</button>{/if}
			</section>
		{/each}
		{#each artifacts as x (x.id)}<section class="well p-3">
				{@render head('artifact', x.by, x.name, lore('artifact', x.id), t(`artifact_${x.kind}`))}
			</section>{/each}

		{#if s.phase === 'playing' && lobby.me}
			<section>
				<h3 class="mb-1.5">{t('names')}</h3>
				<ul class="space-y-1">
					{#each places as p (p.id)}
						<li class="flex items-center gap-2">
							<span class="flex-1">
								{p.name} <span class="hint">{p.region ? t('region') : t(`landmark_${p.kind}`)}</span>
							</span>
							{#if p.by === lobby.me || lobby.isLead}
								<button
									type="button"
									class="btn icon small ghost"
									aria-label="{t('rename')}: {p.name}"
									onclick={() => (naming = { id: p.id, kind: areaKind, name: p.name })}
								>
									<Icon name="pen" size={14} />
								</button>
								{#if p.region}<button
										type="button"
										class="btn icon small ghost"
										aria-label="{t('remove')}: {p.name}"
										onclick={() => lobby.run({ do: 'place', id: p.id, remove: true })}
									>
										<Icon name="trash" size={14} />
									</button>{/if}
							{/if}
						</li>
					{/each}
					{#each rivers as r (r.id)}<li class="flex items-center gap-2">
							<span class="flex-1">{r.name || t('river_nameless')} <span class="hint">{t('river')}</span></span><button
								type="button"
								class="btn icon small ghost"
								aria-label="{t('rename')}: {r.name || t('river')}"
								onclick={() => (naming = { river: r.id, kind: 'river', name: r.name })}
							>
								<Icon name="pen" size={14} />
							</button>
						</li>{/each}
				</ul>
				{#if !places.some((p) => p.region)}<button type="button" class="btn small mt-1.5" onclick={region}>
						<Icon name="pen" size={14} />{t('name_region')}
					</button>{/if}
			</section>
		{/if}
		{#if history.length}
			<details>
				<summary class="font-serif text-lg font-semibold">{t('hex_history')} ({history.length})</summary>
				<ul class="mt-1 space-y-1 text-sm">
					{#each history as e (e.seq)}<li>
							<span class="text-muted">{t('round_n', { n: e.round })}:</span>
							{sentence(e, s)}
						</li>{/each}
				</ul>
			</details>
		{/if}
	</div>
{/if}
{#if naming}
	<Modal title={t('name_region')} onclose={() => (naming = null)}>
		<NameField bind:value={naming.name} kind={naming.kind} race={m.owner[hex]} />
		{#if naming.hexes}<p class="hint mt-2">{t('region_note', { n: naming.hexes.length })}</p>{/if}
		{#snippet footer()}<button type="button" class="btn main" disabled={!naming?.name.trim()} onclick={save}>
				{t('save')}
			</button>{/snippet}
	</Modal>
{/if}
