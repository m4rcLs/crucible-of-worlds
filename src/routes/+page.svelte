<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { continueWorld } from '#lib/client/before.ts';
	import { api } from '#lib/client/lobby.svelte.ts';
	import { pop, settle } from '#lib/client/motion.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import Footer from '#lib/components/Footer.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import MapPicture from '#lib/components/MapPicture.svelte';
	import { locale, t } from '#lib/i18n.ts';
	import { suggest } from '#lib/names/index.ts';

	let name = $state('');
	let player = $state(prefs.name);
	let lang = $state<'en' | 'de'>(locale());
	let code = $state('');
	let busy = $state(false);
	let ideas = $state<string[]>([]);
	/** The world after which a new one begins. */
	let after = $state(page.url.searchParams.get('after') ?? '');
	/** Played on paper around one screen, instead of on the map in the app. */
	let paper = $state(false);
	const old = $derived(prefs.worlds.find((w) => w.id === after)?.name ?? '');
	const roll = () => {
		ideas = suggest({ kind: 'world', style: 'mixed', lang });
	};
	$effect(roll);

	async function create(practice = false) {
		busy = true;
		try {
			const world = practice ? t('practice_name') : name.trim();
			const { id } = await api('/api/lobbies', 'POST', {
				name: world,
				player: player.trim() || t('practice_you'),
				lang: practice ? locale() : lang,
				playerLang: locale(),
				practice,
				paper: paper && !practice && !after
			});
			if (!practice) prefs.name = player.trim();
			// Without the old world the new one is there all the same, and the set-up offers it again.
			if (after && !practice) await continueWorld(id, lang, after);
			// The world joins the list below only after the page has changed. Otherwise the list would jump in for a moment.
			await goto(`/l/${id}`).finally(() => prefs.visit(id, world));
		} catch (e: any) {
			toast(t(e.status === 429 ? 'too_fast' : 'create_failed'), true);
		} finally {
			busy = false;
		}
	}
	async function join(e: Event) {
		e.preventDefault();
		try {
			const { id } = await api('/api/code', 'POST', { code });
			await goto(`/l/${id}`);
		} catch (x: any) {
			toast(t(x.status === 429 ? 'too_fast' : 'code_wrong'), true);
		}
	}
</script>

<svelte:head>
	<title>{t('app_name')}</title>
	<meta name="description" content={t('home_lead')} />
</svelte:head>

<header class="relative overflow-hidden">
	<div class="scene absolute inset-0" aria-hidden="true"><MapPicture /></div>
	<div class="dusk absolute inset-0" aria-hidden="true"></div>
	<div class="relative mx-auto flex max-w-5xl flex-col items-start px-4 pt-4 pb-40 sm:pb-52">
		<button type="button" class="btn small self-end" onclick={() => (ui.display = true)}>
			<Icon name="settings" size={16} />{t('display')}
		</button>
	</div>
</header>
<main class="mx-auto -mt-32 max-w-5xl px-4 sm:-mt-40">
	<div class="card high rise relative p-5 sm:p-8">
		<h1 class="text-4xl sm:text-5xl">{t('app_name')}</h1>
		<p class="mt-2 max-w-2xl text-lg">{t('home_lead')}</p>
		<div class="mt-6 grid gap-8 md:grid-cols-[3fr_2fr]">
			<form
				onsubmit={(e) => {
					e.preventDefault();
					create();
				}}
			>
				<h2 class="mb-3">{t('home_new')}</h2>
				{#if after}<p class="well mb-3 flex items-center gap-2 p-2.5">
						<Icon name="history" size={18} />
						<span class="min-w-0 flex-1 break-words">{t('later_after', { name: old || t('old_unnamed') })}</span>
						<button
							type="button"
							class="btn icon small ghost"
							aria-label={t('old_off')}
							title={t('old_off')}
							onclick={() => (after = '')}
						>
							<Icon name="close" size={16} />
						</button>
					</p>{/if}
				<label class="label" for="w">{t('world_name')}</label>
				<input id="w" class="field" bind:value={name} required maxlength="60" autocomplete="off" />
				<div class="mt-1.5 mb-3 flex flex-wrap items-center gap-1.5">
					{#each ideas as x (x)}<button type="button" class="chip" aria-pressed={name === x} onclick={() => (name = x)}>
							{x}
						</button>{/each}
					<button type="button" class="btn icon small ghost" aria-label={t('names_new')} onclick={roll}>
						<Icon name="refresh" size={16} />
					</button>
				</div>
				<div class="grid gap-3 sm:grid-cols-2">
					<div>
						<label class="label" for="p">{t('your_name')}</label>
						<input id="p" class="field" bind:value={player} required maxlength="30" autocomplete="nickname" />
					</div>
					<div>
						<label class="label" for="l">{t('world_language')}</label>
						<select id="l" class="field" bind:value={lang}>
							<option value="en">English</option>
							<option value="de">Deutsch</option>
						</select>
					</div>
				</div>
				<p class="hint mt-1">{t('world_language_note')}</p>
				{#if !after}<fieldset class="mt-4">
						<legend class="label">{t('home_how')}</legend>
						<div class="grid gap-2 sm:grid-cols-2">
							{#each [false, true] as x (x)}<label class="well flex cursor-pointer items-start gap-2.5 p-2.5">
									<input
										type="radio"
										class="accent-accent mt-1 size-4 shrink-0"
										name="how"
										bind:group={paper}
										value={x}
									/>
									<span>
										<strong>{t(x ? 'home_paper' : 'home_app')}</strong>
										<span class="hint block">{t(x ? 'home_paper_s' : 'home_app_s')}</span>
									</span>
								</label>{/each}
						</div>
					</fieldset>{/if}
				<button class="btn main early mt-4" disabled={busy || !ui.ready}><Icon name="plus" />{t('home_create')}</button>
			</form>
			<div class="space-y-8">
				<form onsubmit={join}>
					<h2 class="mb-3">{t('home_join')}</h2>
					<label class="label" for="c">{t('code')}</label>
					<div class="flex gap-2">
						<input
							id="c"
							class="field font-mono tracking-widest uppercase"
							bind:value={code}
							required
							minlength="6"
							maxlength="6"
							autocomplete="off"
						/>
						<button class="btn early" disabled={!ui.ready}>{t('join')}</button>
					</div>
					<p class="hint mt-1">{t('home_join_note')}</p>
				</form>
				<div>
					<h2 class="mb-2">{t('practice')}</h2>
					<p class="hint mb-3">{t('practice_note')}</p>
					<button type="button" class="btn early" disabled={busy || !ui.ready} onclick={() => create(true)}>
						<Icon name="world" />{t('practice_start')}
					</button>
				</div>
			</div>
		</div>
	</div>
	{#if prefs.worlds.length}
		<section class="rise mt-10" style:--i={2}>
			<h2 class="mb-3">{t('my_worlds')}</h2>
			<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each prefs.worlds as w (w.id)}
					<li class="card lift flex items-center gap-2 p-3" out:pop animate:settle>
						<a href="/l/{w.id}" class="min-w-0 flex-1 no-underline">
							<strong class="block truncate font-serif text-lg">{w.name}</strong>
							<span class="hint">{t('last_visit', { date: new Date(w.at).toLocaleDateString(locale()) })}</span>
						</a>
						<button
							type="button"
							class="btn icon small ghost"
							aria-label={t('worlds_forget', { name: w.name })}
							title={t('worlds_forget', { name: w.name })}
							onclick={() => prefs.forget(w.id)}
						>
							<Icon name="close" size={16} />
						</button>
					</li>
				{/each}
			</ul>
			<p class="hint mt-2">{t('my_worlds_note')}</p>
		</section>
	{/if}
	<section class="mt-10 grid gap-6 md:grid-cols-3">
		{#each [1, 2, 3] as n (n)}
			<div class="rise" style:--i={n + 2}>
				<h2>{t(`home_point${n}`)}</h2>
				<p class="mt-1">{t(`home_point${n}_text`)}</p>
			</div>
		{/each}
	</section>
</main>
<Footer />

<style>
	/* The land sinks into the page, and moves more slowly than the page when scrolling. */
	.dusk {
		background: linear-gradient(transparent 35%, color-mix(in oklab, transparent, var(--bg) 70%) 78%, var(--bg));
	}
	@supports (animation-timeline: scroll()) {
		.scene {
			animation: drift linear both;
			animation-timeline: scroll();
			animation-range: 0 24rem;
		}
	}
	@keyframes drift {
		to {
			transform: translateY(6rem) scale(1.06);
		}
	}
</style>
