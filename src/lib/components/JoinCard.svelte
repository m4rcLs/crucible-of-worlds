<script lang="ts">
	import { api } from '#lib/client/lobby.svelte.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { reject } from '#lib/content/chronicle.ts';
	import { colors, symbols } from '#lib/engine/catalog.ts';
	import { locale, t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Footer from './Footer.svelte';
	import LookPicker from './LookPicker.svelte';

	interface Invite {
		name: string;
		phase: string;
		former: string | null;
		open: boolean;
		players: { name: string; color: string; symbol: string }[];
		paper?: boolean;
		/** People at the shared screen who can go on with a phone of their own. */
		seats?: { id: string; name: string; color: string; symbol: string }[];
	}
	let { id, invite, viewer = false }: { id: string; invite: Invite; viewer?: boolean } = $props();
	const free = $derived(colors.filter((c) => !invite.players.some((p) => p.color === c)));
	// svelte-ignore state_referenced_locally
	let name = $state(invite.former ?? prefs.name);
	// svelte-ignore state_referenced_locally
	let color = $state<string>(free[0]);
	// svelte-ignore state_referenced_locally
	let symbol = $state<string>(symbols[invite.players.length % symbols.length]);
	let error = $state('');
	const join = (e: Event) => {
		e.preventDefault();
		void enter({ name, color, symbol, lang: locale() }, name.trim());
	};
	async function enter(as: object, called: string) {
		error = '';
		try {
			await api(`/api/l/${id}/join`, 'POST', as);
			prefs.name = called;
			prefs.save();
			location.reload();
		} catch (x: any) {
			error = x.status === 429 ? t('too_fast') : reject(x.message);
		}
	}
</script>

<main class="mx-auto max-w-lg px-4 pt-10">
	<form class="card high rise p-6" onsubmit={join}>
		<p class="hint">{t('invite_to')}</p>
		<h1>{invite.name}</h1>
		{#if invite.players.length}
			<ul class="mt-4 flex flex-wrap gap-2">
				{#each invite.players as p (p.name)}<li class="chip"><Badge seat={p} size={18} />{p.name}</li>{/each}
			</ul>
		{/if}
		{#if invite.paper}<p class="mt-4">{t('paper_join')}</p>{/if}
		{#if invite.seats?.length}
			<h2 class="mt-5 mb-2 text-xl">{t('paper_which')}</h2>
			<div class="flex flex-wrap gap-2">
				{#each invite.seats as p (p.id)}<button type="button" class="btn" onclick={() => enter({ seat: p.id }, p.name)}>
						<Badge seat={p} size={22} />{p.name}
					</button>{/each}
			</div>
			{#if invite.open}<h2 class="mt-6 text-xl">{t('paper_new')}</h2>{/if}
		{/if}
		{#if invite.open || invite.former}
			{#if invite.phase === 'playing'}<p class="hint mt-4">{t('invite_late')}</p>{/if}
			<label class="label mt-5" for="n">{t('your_name')}</label>
			<input id="n" class="field" bind:value={name} required maxlength="30" autocomplete="nickname" />
			<LookPicker bind:color bind:symbol taken={invite.players.map((p) => p.color)} />
			{#if error}<p class="text-bad mt-3" role="alert">{error}</p>{/if}
			<button class="btn main mt-5 w-full">{t('join')}</button>
		{:else}
			<p class="mt-4">{t('invite_closed')}</p>
			<a class="btn mt-4" href="/">{t('home')}</a>
		{/if}
		{#if viewer}<p class="mt-4"><a href="/l/{id}/world">{t('invite_view')}</a></p>{/if}
		<p class="hint mt-4">{t('invite_back')}</p>
	</form>
</main>
<Footer />
