<script lang="ts">
	import { onDestroy } from 'svelte';
	import { film, pictures, recordable } from '#lib/client/film.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import type { Moment } from '#lib/content/film.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	/** Turns the history of a world into a short film. */
	let { past, onclose }: { past: Moment[]; onclose: () => void } = $props();
	const lobby = getLobby();
	const can = !!recordable();
	let seconds = $state(30);
	let tall = $state(false);
	let part = $state(0);
	let busy = $state<'' | 'film' | 'ages'>('');
	let canvas = $state<HTMLCanvasElement>();
	let stop: AbortController | null = null;
	onDestroy(() => stop?.abort());
	async function make(what: 'film' | 'ages') {
		busy = what;
		part = 0;
		stop = new AbortController();
		const { signal } = stop;
		const job = {
			name: lobby.s.name,
			past,
			pictures: lobby.album,
			tall,
			signal,
			progress: (x: number) => (part = Math.min(1, x))
		};
		try {
			if (what === 'film') await film(job, canvas!, seconds);
			else await pictures(job);
			if (what === 'film') toast(t('film_done'));
		} catch (e) {
			if (!signal.aborted) {
				console.warn(e);
				toast(t('film_failed'), true);
			}
		} finally {
			busy = '';
			// Ends what still listens for this recording.
			stop?.abort();
		}
	}
</script>

{#snippet choice(label: string, list: [string, boolean, () => void][])}
	<div role="group" aria-label={label}>
		<span class="label">{label}</span>
		<div class="flex flex-wrap gap-1.5">
			{#each list as [name, on, pick] (name)}<button
					type="button"
					class="btn small"
					aria-pressed={on}
					disabled={!!busy}
					onclick={pick}
				>
					{name}
				</button>{/each}
		</div>
	</div>
{/snippet}

<Modal title={t('film')} {onclose}>
	<div class="space-y-4">
		<p>{t(can ? 'film_note' : 'film_cannot')}</p>
		{#if can}{@render choice(
				t('film_length'),
				[15, 30, 60].map((n) => [t('film_seconds', { n }), seconds === n, () => (seconds = n)])
			)}{/if}
		{@render choice(t('film_shape'), [
			[t('film_wide'), !tall, () => (tall = false)],
			[t('film_tall'), tall, () => (tall = true)]
		])}
		<canvas
			bind:this={canvas}
			class={[
				'border-line mx-auto max-h-[50dvh] max-w-full rounded-lg border',
				{ hidden: busy !== 'film' || part < 0.4 }
			]}
			aria-hidden="true"
		></canvas>
		{#if busy}
			<div role="status">
				<p class="mb-1.5">{t(busy === 'film' && part >= 0.4 ? 'film_record' : 'film_prepare')}</p>
				<progress class="w-full" value={part} max="1" aria-label={t('film')}></progress>
			</div>
		{/if}
	</div>
	{#snippet footer()}
		{#if busy}<button type="button" class="btn" onclick={() => stop?.abort()}>{t('cancel')}</button>
		{:else}
			<button type="button" class="btn" onclick={() => make('ages')}>
				<Icon name="picture" />{t('film_ages')}
			</button>
			{#if can}<button type="button" class="btn main" onclick={() => make('film')}>
					<Icon name="film" />{t('film_start')}
				</button>{/if}
		{/if}
	{/snippet}
</Modal>
