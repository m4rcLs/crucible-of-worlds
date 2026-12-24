<script lang="ts">
	import { untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { otherStyles } from '#lib/engine/index.ts';
	import { locale, t } from '#lib/i18n.ts';
	import { styleOf, suggest, type NameKind } from '#lib/names/index.ts';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import StylePicker from './StylePicker.svelte';

	let {
		value = $bindable(),
		kind,
		race = null,
		style = '',
		gender = 'any',
		label = '',
		place = '',
		person = '',
		optional = false,
		plain = false
	}: {
		value?: string;
		kind: NameKind;
		/** Names follow the style of this race. */
		race?: string | null;
		style?: string;
		gender?: 'f' | 'm' | 'any';
		label?: string;
		place?: string;
		person?: string;
		optional?: boolean;
		/** The form has its own choice of style. */
		plain?: boolean;
	} = $props();

	const lobby = getLobby();
	const id = $props.id();
	let own = $state('');
	let open = $state(false);
	let round = $state(0);
	const s = $derived(lobby.s);
	const base = $derived(style || (race && s.races[race]?.style) || 'world');
	const active = $derived(own || (base === 'world' ? s.settings.names.style : base));
	const free = $derived(otherStyles(s) || s.gm === lobby.me);
	const used = $derived([
		...[s.races, s.cities, s.orders, s.armies, s.avatars, s.artifacts].flatMap((x) =>
			Object.values(x).map((y) => y.name)
		),
		...Object.values(s.map?.places ?? {}).map((p) => p.name)
	]);
	// Suggestions only change when someone asks, not whenever another player acts.
	let ideas = $state<string[]>([]);
	$effect(() => {
		void [round, kind, active, gender];
		ideas = untrack(suggestNow);
	});
	function suggestNow() {
		return suggest({ kind, style: active, lang: s.lang, gender, place, person, used });
	}
	const taken = $derived(!!value && used.some((x) => x.toLowerCase() === value?.trim().toLowerCase()));
</script>

<div>
	<label class="label" for={id}>
		{label || t('name')}{#if optional}<span class="text-muted font-normal"> · {t('optional')}</span>{/if}
	</label>
	<input {id} class="field" bind:value maxlength="60" autocomplete="off" />
	<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
		{#each ideas as x (x)}
			<button type="button" class="chip" aria-pressed={value === x} onclick={() => (value = x)}>{x}</button>
		{/each}
		<button
			type="button"
			class="btn icon small ghost"
			aria-label={t('names_new')}
			title={t('names_new')}
			onclick={() => round++}
		>
			<Icon name="refresh" size={16} />
		</button>
	</div>
	{#if !plain}<p class="hint mt-1">
			{t('names_style')}: {styleOf(active)?.name[locale()] ?? t('style_mixed')}
			{#if free}<button type="button" class="ml-1 underline" onclick={() => (open = true)}>{t('change')}</button>{/if}
		</p>{/if}
	{#if taken}<p class="hint">{t('names_taken')}</p>{/if}
</div>
{#if open}
	<Modal bind:open title={t('names_style')} wide>
		<StylePicker value={own || base} world onpick={(x) => ((own = x === base ? '' : x), (open = false))} />
	</Modal>
{/if}
