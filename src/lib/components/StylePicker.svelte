<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { alive } from '#lib/engine/index.ts';
	import { locale, t } from '#lib/i18n.ts';
	import { one, styles, type Style } from '#lib/names/index.ts';
	import Icon from './Icon.svelte';

	/** Every style with a description and live examples, so that nobody has to know the languages. */
	let {
		value,
		world = false,
		mixed = true,
		onpick
	}: { value: string; world?: boolean; mixed?: boolean; onpick: (id: string) => void } = $props();
	const lobby = getLobby();
	const groups = ['europe', 'middle', 'asia', 'americas', 'fantasy'] as const;
	let round = $state<Record<string, number>>({});
	const examples = (s: Style, _n: number) =>
		(['person', 'place', 'people'] as const).map((kind) => one({ kind, style: s.id, lang: lobby.s.lang }));
	const users = (id: string) =>
		alive(lobby.s.races)
			.filter((r) => r.style === id)
			.map((r) => r.name);
</script>

{#snippet option(id: string, name: string, about: string)}
	<button
		type="button"
		class="card hover:border-accent block w-full p-3 text-left shadow-none"
		class:!border-accent={value === id}
		aria-pressed={value === id}
		onclick={() => onpick(id)}
	>
		<strong class="font-serif text-lg">{name}</strong>
		<span class="hint block">{about}</span>
	</button>
{/snippet}

<p class="hint mb-3">{t('style_note')}</p>
<div class="mb-4 grid gap-2 sm:grid-cols-2">
	{#if world}{@render option('world', t('style_world'), t('style_world_about'))}{/if}
	{#if mixed}{@render option('mixed', t('style_mixed'), t('style_mixed_about'))}{/if}
</div>
{#each groups as g (g)}
	<h3 class="mt-4 mb-2">{t(`style_group_${g}`)}</h3>
	<div class="grid gap-2 sm:grid-cols-2">
		{#each styles.filter((s) => s.group === g) as s (s.id)}
			<div class="card relative shadow-none" class:!border-accent={value === s.id}>
				<button
					type="button"
					class="block w-full p-3 pr-12 text-left"
					aria-pressed={value === s.id}
					onclick={() => onpick(s.id)}
				>
					<strong class="font-serif text-lg">{s.name[locale()]}</strong>
					<span class="hint block">{s.about[locale()]}</span>
					<span class="mt-1.5 block text-sm italic">{examples(s, round[s.id] ?? 0).join(' · ')}</span>
					{#if users(s.id).length}<span class="hint mt-1 block">
							{t('style_used', { names: users(s.id).join(', ') })}
						</span>{/if}
				</button>
				<button
					type="button"
					class="btn icon small ghost absolute top-2 right-2"
					aria-label={t('style_examples')}
					onclick={() => (round[s.id] = (round[s.id] ?? 0) + 1)}
				>
					<Icon name="refresh" size={16} />
				</button>
			</div>
		{/each}
	</div>
{/each}
