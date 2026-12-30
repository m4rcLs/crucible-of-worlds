<script lang="ts">
	import { onMount } from 'svelte';
	import { api, getLobby } from '#lib/client/lobby.svelte.ts';
	import { download } from '#lib/client/files.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { sentence } from '#lib/content/chronicle.ts';
	import { hexLine } from '#lib/content/hex.ts';
	import { concerns, facts, hexOf, KINDS, markdown, stories, tales } from '#lib/content/lore.ts';
	import { readable, speaksOf } from '#lib/content/mentions.ts';
	import { setMapView } from '#lib/client/map.ts';
	import { evolve, find, voided, type Game, type GameEvent, type Ref, type Thingy } from '#lib/engine/index.ts';
	import { locale, t } from '#lib/i18n.ts';
	import type { MapView } from '#lib/map/view.ts';
	import Badge from './Badge.svelte';
	import Before from './Before.svelte';
	import Chronicle from './Chronicle.svelte';
	import Epilogue from './Epilogue.svelte';
	import Icon from './Icon.svelte';
	import Linked from './Linked.svelte';
	import Later from './Later.svelte';
	import MapBox from './MapBox.svelte';
	import MapPhoto from './MapPhoto.svelte';
	import NameField from './NameField.svelte';
	import PaletteLists from './PaletteLists.svelte';
	import Film from './Film.svelte';
	import Picture from './Picture.svelte';
	import PictureTools from './PictureTools.svelte';
	import Stats from './Stats.svelte';
	import type { Moment } from '#lib/content/film.ts';
	import { pictured } from '#lib/client/pictures.svelte.ts';
	import Ties from './Ties.svelte';
	import Write from './Write.svelte';
	import { glide } from '#lib/client/motion.ts';
	import { ui } from '#lib/client/ui.svelte.ts';

	/** The world to read: chronicle, lore pages, statistics and the map through time. */
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const all = ['chronicle', 'lore', 'before', 'ties', 'epilogue', 'time', 'stats', 'export'] as const;
	const tabs = $derived(
		all.filter((x) =>
			x === 'before'
				? s.before
				: x === 'time'
					? !s.paper
					: x !== 'epilogue' || s.epilogue || lobby.log.some((e) => e.type === 'epilogue')
		)
	);
	let tab = $state<(typeof all)[number]>('chronicle');
	let ref = $state<Ref | null>(null);
	let hex = $state(-1);
	let view = $state<MapView | null>(null);
	setMapView(() => view);
	const told = $derived(stories(lobby.log));
	let edit = $state(false);
	let draft = $state({ name: '', epithet: '', desc: '' });
	let labels = $state(true);
	const thing = $derived(ref ? find(s, ref) : undefined);
	const mine = $derived(
		!!thing && !!lobby.me && (lobby.isLead || thing.by === lobby.me || thing.creators?.includes(lobby.me))
	);

	function follow() {
		if (location.hash === '#epilogue' && tabs.includes('epilogue')) tab = 'epilogue';
		if (location.hash === '#before' && s.before) tab = 'before';
		const m = location.hash.match(/^#(race|city|avatar|order|army|artifact):(\w+)$/);
		if (!m) return;
		ref = { t: m[1] as Thingy, id: m[2] };
		tab = 'lore';
		edit = false;
		show(hexOf(s, ref));
	}
	onMount(() => {
		setTimeout(follow, 50);
	});
	function show(h: number | undefined) {
		if (h === undefined || h < 0) return;
		hex = h;
		view?.centre(h);
	}
	function begin() {
		draft = { name: thing.name, epithet: thing.epithet ?? '', desc: thing.desc };
		edit = true;
	}
	async function save() {
		if (
			(
				await lobby.run({
					do: 'describe',
					ref,
					name: draft.name,
					epithet: ref?.t === 'avatar' ? draft.epithet : undefined,
					desc: draft.desc
				})
			).ok
		)
			edit = false;
	}

	/* Time slider: the state after every round is rebuilt from the history. */
	let past = $state.raw<Moment[] | null>(null);
	let at = $state(0);
	let playing = $state(false);
	let film = $state(false);
	let loading = $state(false);
	async function history() {
		if (past || loading) return;
		loading = true;
		try {
			const h = (await api(`/api/l/${lobby.id}/history`)) as { start: Game; events: GameEvent[] };
			const gone = voided(h.events);
			const out: Moment[] = [];
			let now = h.start;
			let list: GameEvent[] = [];
			for (const e of h.events) {
				if (gone.has(e.seq)) continue;
				now = evolve(now, e);
				if ((!now.map && !now.paper) || now.phase === 'waiting') continue;
				if (e.type === 'round' || !out.length) {
					list = [];
					out.push({ round: now.round, age: now.age, year: now.year, events: list, state: now });
				}
				out[out.length - 1].state = now;
				if (!e.data.quiet && e.type !== 'round') list.push(e);
			}
			past = out;
			at = Math.max(0, out.length - 1);
		} catch {
			toast(t('offline'), true);
		} finally {
			loading = false;
		}
	}
	$effect(() => {
		if (tab === 'time' || tab === 'ties') void history();
		else playing = false;
	});
	$effect(() => {
		if (!playing) return;
		const timer = setInterval(() => {
			if (past && at < past.length - 1) at++;
			else playing = false;
		}, 1300);
		return () => clearInterval(timer);
	});
	const moment = $derived((tab === 'time' || tab === 'ties') && past ? past[at] : null);
	const game = $derived(moment ? moment.state : s);

	async function png() {
		try {
			download(`${s.name}.png`, await view!.picture(labels));
		} catch {
			toast(t('export_failed'), true);
		}
	}
	/** The world file also carries the pictures, written as text. */
	async function album() {
		const out: Record<string, string> = {};
		for (const [k, src] of Object.entries(lobby.album)) {
			const b = await fetch(src).then((r) => (r.ok ? r.blob() : null));
			if (!b) continue;
			out[k] = await new Promise((ok, no) => {
				const f = new FileReader();
				f.onload = () => ok(f.result as string);
				f.onerror = no;
				f.readAsDataURL(b);
			});
		}
		return out;
	}
	async function world() {
		const pictures = await album().catch(() => null);
		if (!pictures) return toast(t('export_failed'), true);
		download(
			`${s.name}.json`,
			JSON.stringify({
				app: 'crucible-of-worlds',
				version: 1,
				name: s.name,
				exported: new Date().toISOString(),
				settings: s.settings,
				map: s.map,
				state: s,
				pictures,
				chronicle: lobby.log
					.filter((e) => e.type === 'story' || !e.data.quiet)
					.map((e) => ({ ...e, text: e.type === 'story' ? readable(e.data.text, s) : sentence(e, s) }))
			})
		);
	}
</script>

{#snippet slider()}
	<div class="flex items-center gap-2">
		<button type="button" class="btn icon" aria-label={t('time_back')} disabled={!at} onclick={() => at--}>
			<Icon name="left" />
		</button>
		<input
			type="range"
			class="accent-accent flex-1"
			min="0"
			max={past!.length - 1}
			bind:value={at}
			aria-label={t('tab_time')}
			aria-valuetext={moment ? t('round_n', { n: moment.round }) : ''}
		/>
		<button
			type="button"
			class="btn icon"
			aria-label={t('time_next')}
			disabled={at >= past!.length - 1}
			onclick={() => at++}
		>
			<Icon name="right" />
		</button>
		<button
			type="button"
			class="btn small"
			onclick={() => (!playing && at >= past!.length - 1 && (at = 0), (playing = !playing))}
		>
			{t(playing ? 'time_stop' : 'time_play')}
		</button>
	</div>
{/snippet}

{#if film && past}<Film {past} onclose={() => (film = false)} />{/if}
<svelte:window onhashchange={follow} />
<div class="flex h-dvh flex-col overflow-hidden">
	<header class="cloth top border-line flex flex-wrap items-center gap-3 border-b px-3 py-2">
		{#if lobby.me}<a class="btn small" href="/l/{lobby.id}"><Icon name="left" size={16} />{t('to_map')}</a>{:else}<a
				class="btn small icon"
				href="/"
				aria-label={t('home')}
			>
				<Icon name="home" size={16} />
			</a>{/if}
		<h1 class="min-w-0 truncate text-xl">{s.name}</h1>
		{#if !lobby.me}<span class="chip">{t('viewer')}</span>{/if}
		<nav class="ml-auto flex flex-wrap gap-1.5" aria-label={t('views')}>
			<div class="glide flex flex-wrap gap-1" {@attach glide}>
				{#each tabs as x (x)}<button
						type="button"
						class="btn small ghost !bg-transparent !border-transparent !shadow-none"
						aria-pressed={tab === x}
						onclick={() => ((tab = x), (ref = null))}
					>
						{t(`tab_${x}`)}
					</button>{/each}
			</div>
			<button type="button" class="btn small icon" aria-label={t('display')} onclick={() => (ui.display = true)}>
				<Icon name="settings" size={16} />
			</button>
		</nav>
	</header>
	<div class="flex min-h-0 flex-1 flex-col md:flex-row">
		<div class="border-line h-[36dvh] min-w-0 border-b md:h-auto md:flex-[5] md:border-r md:border-b-0">
			{#if s.map}<MapBox
					{game}
					marks={{ selected: hex }}
					bind:view
					onpick={(h) => (hex = h)}
				/>{:else if s.paper}<MapPhoto />{:else}<p class="hint p-6">
					{t('no_map')}
				</p>{/if}
		</div>
		<main class="paper sheet min-h-0 flex-1 md:max-w-[40rem] md:flex-[4]">
			{#key tab}<div class="appear scroll-y h-full">
					{#if tab === 'chronicle'}
						{#if hex >= 0}<p class="border-line flex items-center gap-2 border-b px-3 py-2 text-sm">
								<span class="flex-1">{hexLine(s, hex)}</span><button
									type="button"
									class="btn icon small ghost"
									aria-label={t('close')}
									onclick={() => (hex = -1)}
								>
									<Icon name="close" size={14} />
								</button>
							</p>{/if}
						<Chronicle onplace={show} />
					{:else if tab === 'lore'}
						<div class="p-4">
							{#if thing && ref}
								<button type="button" class="btn small mb-3" onclick={() => ((ref = null), (location.hash = ''))}>
									<Icon name="left" size={16} />{t('tab_lore')}
								</button>
								<div class="flex flex-wrap items-start gap-x-4 gap-y-2">
									<Picture of={ref} name={thing.name} size={128} />
									<div class="min-w-48 flex-1">
										<h2 class="text-3xl">
											{thing.name}{#if thing.epithet}<span class="text-muted">, {thing.epithet}</span>{/if}
										</h2>
										<p class="hint">
											{t(ref.t)} · {t('since_round', { n: thing.since })}{thing.gone ? ` · ${t('gone')}` : ''}
										</p>
									</div>
								</div>
								{#if edit}
									<div class="mt-4 space-y-3">
										<NameField
											bind:value={draft.name}
											kind={{
												race: 'people',
												city: 'place',
												avatar: 'person',
												order: 'order',
												army: 'army',
												artifact: 'artifact'
											}[ref.t] as 'person'}
											race={ref.t === 'race' ? thing.id : thing.race}
											style={ref.t === 'race' ? thing.style : ''}
										/>
										{#if ref.t === 'avatar'}<label class="block">
												<span class="label">{t('epithet')}</span><input
													class="field"
													bind:value={draft.epithet}
													maxlength="80"
												/>
											</label>{/if}
										<div>
											<span class="label" aria-hidden="true">{t('description')}</span>
											<Write class="!min-h-40" bind:value={draft.desc} max={4000} label={t('description')} hint />
										</div>
										<div class="flex gap-2">
											<button type="button" class="btn main" onclick={save}>{t('save')}</button><button
												type="button"
												class="btn"
												onclick={() => (edit = false)}
											>
												{t('cancel')}
											</button>
										</div>
									</div>
								{:else}
									{#if thing.desc}<p class="mt-3 font-serif text-lg whitespace-pre-line">
											<Linked text={thing.desc} />
										</p>{:else if mine}<p class="hint mt-3">
											{t('no_description')}
										</p>{/if}
									<div class="mt-3 flex flex-wrap gap-2">
										{#if mine}<button type="button" class="btn small" onclick={begin}>
												<Icon name="pen" size={16} />{t('describe')}
											</button>{/if}
										{#if hexOf(s, ref) !== undefined}<button
												type="button"
												class="btn small"
												onclick={() => show(hexOf(s, ref!))}
											>
												<Icon name="place" size={16} />{t('show_place')}
											</button>{/if}
										{#if pictured(ref)}<PictureTools of={ref} name={thing.name} {mine} />{/if}
									</div>
								{/if}
								<dl class="mt-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
									{#each facts(s, ref) as [a, b] (a)}<dt class="text-muted">{a}</dt>
										<dd>{b}</dd>{/each}
								</dl>
								{#if ref.t === 'artifact' && thing.history.length}
									<h3 class="mt-6 mb-1">{t('provenance')}</h3>
									<ol class="space-y-0.5">
										{#each thing.history as h, i (i)}<li>
												<span class="text-muted">{t('round_n', { n: h.round })}:</span>
												{t(`moved_${h.text}`, { who: h.who })}
											</li>{/each}
									</ol>
								{/if}
								<h3 class="mt-6">{t('tab_chronicle')}</h3>
								<div class="-mx-3">
									{#key ref.id}<Chronicle
											onplace={show}
											only={(e) => concerns(e, ref!, thing.name) || tales(e, told).some((x) => speaksOf(x.text, ref!))}
										/>{/key}
								</div>
							{:else}
								{#each KINDS as k (k.t)}
									{@const list = Object.values(s[k.table]) as any[]}
									{#if list.length}
										<h2 class="mt-5 mb-2 first:mt-0">{t(`things_${k.t}`)}</h2>
										<ul class="grid gap-2 sm:grid-cols-2">
											{#each list as x (x.id)}
												<li>
													<div class="card lift relative flex items-center gap-2 p-2.5" class:opacity-60={x.gone}>
														<Badge seat={s.seats[x.by ?? x.creators?.[0]]} size={22} />
														<!-- The link covers the whole card, only the picture lies above it. -->
														<Picture of={{ t: k.t, id: x.id }} name={x.name} size={40} quiet />
														<a href="#{k.t}:{x.id}" class="min-w-0 no-underline after:absolute after:inset-0">
															<span class="block truncate font-semibold">{x.name}</span>{#if x.epithet || x.gone}<span
																	class="hint block truncate"
																>
																	{x.gone ? t('gone') : x.epithet}
																</span>{/if}
														</a>
													</div>
												</li>
											{/each}
										</ul>
									{/if}
								{/each}
								{#if s.map && Object.keys(s.map.places).length}
									<h2 class="mt-5 mb-2">{t('places')}</h2>
									<ul class="flex flex-wrap gap-1.5">
										{#each Object.values(s.map.places) as p (p.id)}<li>
												<button type="button" class="chip" onclick={() => show(p.hexes[0])}>{p.name}</button>
											</li>{/each}
									</ul>
								{/if}
								{#if s.palette.entries.length}<h2 class="mt-5 mb-2">{t('phase_palette')}</h2>
									<PaletteLists />{/if}
								{#if !KINDS.some((k) => Object.keys(s[k.table]).length)}<p class="hint">{t('lore_empty')}</p>{/if}
							{/if}
						</div>
					{:else if tab === 'before'}<Before onplace={show} />
					{:else if tab === 'epilogue'}<Epilogue />
					{:else if tab === 'time'}
						<div class="p-4">
							{#if loading}<p class="hint">{t('loading')}</p>
							{:else if !past?.length}<p class="hint">{t('chronicle_empty')}</p>
							{:else}
								{@render slider()}
								{#if past.length > 1}<button type="button" class="btn small mt-3" onclick={() => (film = true)}>
										<Icon name="film" size={16} />{t('film')}
									</button>{/if}
								{#if moment}
									<h2 class="mt-4">{t(`age_${moment.age}`)} · {t('round_n', { n: moment.round })}</h2>
									<p class="hint">{t('year_n', { n: moment.year.toLocaleString(locale()) })}</p>
									<ul class="mt-3 space-y-1.5">
										{#each moment.events.filter((e) => e.type !== 'endTurn') as e (e.seq)}<li class="flex gap-2">
												{#if e.seat}<Badge seat={s.seats[e.seat]} size={18} />{/if}<span>
													{sentence(e, moment.state)}
												</span>
											</li>{/each}
									</ul>
								{/if}
							{/if}
						</div>
					{:else if tab === 'ties'}
						{#if past && past.length > 1}
							<div class="px-4 pt-4">
								{@render slider()}
								{#if moment}<p class="hint mt-1">
										{t(`age_${moment.age}`)} · {t('round_n', { n: moment.round })}
									</p>{/if}
							</div>
						{/if}
						<Ties {game} />
					{:else if tab === 'stats'}<Stats />
					{:else}
						<div class="space-y-6 p-4">
							{#if !s.paper}<section>
									<h2 class="mb-1">{t('export_png')}</h2>
									<p class="hint mb-2">{t('export_png_note', { look: t(`look_${prefs.look}`) })}</p>
									<label class="mb-2 flex items-center gap-2">
										<input type="checkbox" class="accent-accent size-4" bind:checked={labels} />{t('export_labels')}
									</label>
									<button type="button" class="btn" disabled={!s.map} onclick={png}><Icon name="download" />PNG</button>
								</section>{/if}
							<section>
								<h2 class="mb-1">{t('export_md')}</h2>
								<p class="hint mb-2">{t('export_md_note')}</p>
								<button
									type="button"
									class="btn"
									onclick={() => download(`${s.name}.md`, markdown(s, lobby.log, lobby.chat), 'text/markdown')}
								>
									<Icon name="download" />Markdown
								</button>
							</section>
							<section>
								<h2 class="mb-1">{t('export_json')}</h2>
								<p class="hint mb-2">{t('export_json_note')}</p>
								<button type="button" class="btn" onclick={world}><Icon name="download" />JSON</button>
							</section>
							{#if lobby.me && s.map}<Later />{/if}
						</div>
					{/if}
				</div>{/key}
		</main>
	</div>
</div>
