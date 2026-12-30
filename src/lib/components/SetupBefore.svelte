<script lang="ts">
	import { continueFile, continueWorld } from '#lib/client/before.ts';
	import { readJson } from '#lib/client/files.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';

	/** Lets this world begin a thousand years after another one. */
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const off = $derived(!lobby.isLead);
	const worlds = $derived(prefs.worlds.filter((w) => w.id !== lobby.id));
	let from = $state('');
	let busy = $state(false);
	let file = $state<HTMLInputElement>();
	const alive = $derived(Object.values(s.before?.things ?? {}).filter((x) => x.fate !== 'gone').length);

	async function start() {
		busy = true;
		await continueWorld(lobby.id, s.lang, from).finally(() => (busy = false));
	}
	async function load() {
		const x = await readJson(file);
		if (!x?.state) return toast(t('x_file'), true);
		busy = true;
		await continueFile(lobby.id, s.lang, x).finally(() => (busy = false));
	}
</script>

<section>
	<h3 class="mb-1">{t('old')}</h3>
	{#if s.before}
		<p class="card mb-3 p-3">
			<strong class="font-serif text-lg">{s.before.name}</strong>
			<span class="block">{t('old_chosen', { n: alive, all: Object.keys(s.before.things).length })}</span>
		</p>
		{#if !off}<button type="button" class="btn small" onclick={() => lobby.run({ do: 'before', off: true })}>
				<Icon name="close" size={16} />{t('old_off')}
			</button>{/if}
	{:else}
		<p class="hint mb-2">{t('old_note')}</p>
		{#if off}<p class="hint">{t('old_none')}</p>
		{:else}
			{#if worlds.length}
				<label class="label" for="old">{t('old_world')}</label>
				<div class="flex flex-wrap gap-2">
					<select id="old" class="field min-w-40 flex-1" bind:value={from}>
						<option value="">{t('choose')}</option>
						{#each worlds as w (w.id)}<option value={w.id}>{w.name}</option>{/each}
					</select>
					<button type="button" class="btn" disabled={!from || busy} onclick={start}>
						<Icon name="history" size={16} />{t('old_start')}
					</button>
				</div>
				<p class="hint mt-1.5">{t('old_shared')}</p>
			{/if}
			<button type="button" class="btn small mt-2" disabled={busy} onclick={() => file?.click()}>
				{t('old_file')}
			</button>
			<input
				bind:this={file}
				type="file"
				accept="application/json,.json"
				class="hidden"
				aria-label={t('old_file')}
				onchange={load}
			/>
		{/if}
	{/if}
</section>
