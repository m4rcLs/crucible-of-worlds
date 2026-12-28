<script lang="ts">
	import { untrack } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { close, open, suggest, writing, type Chosen, type Target } from '#lib/content/mentions.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';

	/** A text field that suggests the names of this world after "@" and links them. */
	let {
		// Without a default, because a story that has not been begun is undefined.
		value = $bindable(),
		label,
		max,
		placeholder = '',
		line = false,
		above = false,
		links = true,
		hint = false,
		focus = false,
		required = false,
		class: extra = ''
	}: {
		value?: string;
		label: string;
		max: number;
		placeholder?: string;
		/** One line instead of several. */
		line?: boolean;
		/** Suggestions stand above the field instead of below it. */
		above?: boolean;
		/** Without links, only the plain names are inserted. */
		links?: boolean;
		/** Explains "@" below the field. */
		hint?: boolean;
		focus?: boolean;
		required?: boolean;
		class?: HTMLInputAttributes['class'];
	} = $props();
	const lobby = getLobby();
	const id = $props.id();
	let box = $state<HTMLTextAreaElement | HTMLInputElement>();
	let shown = $state('');
	let chosen: Chosen = new Map();
	/** What this field handed out last, to notice when somebody else changes the text. */
	let last: string | undefined;
	$effect.pre(() => {
		const now = value ?? '';
		if (now === last) return;
		untrack(() => {
			({ shown, chosen } = links ? open(now, lobby.s) : { shown: now, chosen: new Map() });
			last = now;
		});
	});

	let now = $state.raw<{ from: number; query: string } | null>(null);
	/** Where suggestions were sent away. They come back with the next "@". */
	let quiet = -1;
	let at = $state(0);
	const list = $derived(now ? suggest(lobby.s, now.query) : []);
	const active = $derived(list.length ? Math.min(at, list.length - 1) : -1);

	function write() {
		const text = links ? close(shown, lobby.s, chosen) : shown;
		// Links are longer than names. A text that is full keeps its words and does without them.
		value = last = text.length > max ? shown.slice(0, max) : text;
	}
	function look() {
		const next = box ? writing(box.value, box.selectionStart ?? 0) : null;
		if (next?.from !== quiet) quiet = -1;
		if (next?.query !== now?.query) at = 0;
		now = next && next.from !== quiet ? next : null;
	}
	const kind = (x: Target) => t(x.t === 'place' ? 'mention_place' : x.t);
	const picture = (x: Target) => (x.t === 'place' || x.t === 'river' ? 'place' : x.t);
	function pick(x: Target) {
		if (!now || !box) return;
		const caret = box.selectionStart ?? shown.length;
		const word = `${links ? '@' : ''}${x.name}`;
		const rest = shown.slice(caret);
		const gap = /^[\s.,;:!?)]/.test(rest) ? '' : ' ';
		const next = now.from + word.length + gap.length;
		quiet = now.from;
		chosen.set(x.name, `${x.t}:${x.id}`);
		shown = (shown.slice(0, now.from) + word + gap + rest).slice(0, max);
		now = null;
		write();
		box.focus();
		requestAnimationFrame(() => box?.setSelectionRange(next, next));
	}
	function keys(e: KeyboardEvent) {
		if (!now || !list.length || e.isComposing) return;
		if (e.key === 'ArrowDown') at = (active + 1) % list.length;
		else if (e.key === 'ArrowUp') at = (active + list.length - 1) % list.length;
		else if (e.key === 'Enter' || e.key === 'Tab') pick(list[active]);
		else if (e.key === 'Escape') {
			quiet = now.from;
			now = null;
		} else return;
		e.preventDefault();
		e.stopPropagation();
	}
	const attributes = $derived({
		class: ['field', extra],
		maxlength: max,
		placeholder,
		required,
		'aria-label': label,
		'aria-autocomplete': 'list' as const,
		'aria-controls': list.length ? `${id}-list` : undefined,
		'aria-activedescendant': list.length ? `${id}-${active}` : undefined,
		autocomplete: 'off' as const,
		oninput: () => ((shown = box!.value), write(), look()),
		onkeyup: (e: KeyboardEvent) => /^(Arrow(Left|Right)|Home|End)$/.test(e.key) && look(),
		onclick: look,
		onkeydown: keys,
		// Not at once: otherwise a button below would move away while it is being pressed.
		onblur: () => setTimeout(() => document.activeElement !== box && (now = null), 250)
	});
	$effect(() => {
		if (focus) box?.focus();
	});
</script>

{#snippet menu()}
	{#if list.length}
		<ul
			id="{id}-list"
			class="card high my-1 overflow-hidden py-1 text-sm"
			role="listbox"
			aria-label={t('mention_list')}
		>
			{#each list as x, i (`${x.t}:${x.id}`)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="{id}-{i}"
					class="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 {i === active
						? 'bg-accent text-(--on-accent)'
						: ''}"
					role="option"
					aria-selected={i === active}
					onpointerenter={() => (at = i)}
					onmousedown={(e) => e.preventDefault()}
					onclick={() => pick(x)}
				>
					<Icon name={picture(x)} size={16} /><span class="min-w-0 flex-1 truncate font-semibold">{x.name}</span><span
						class="shrink-0 opacity-75"
					>
						{kind(x)}{x.gone ? ` · ${t('gone')}` : ''}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<div class="min-w-0 flex-1">
	{#if above}{@render menu()}{/if}
	{#if line}<input {...attributes} bind:this={box} bind:value={shown} />{:else}<textarea
			{...attributes}
			bind:this={box}
			bind:value={shown}></textarea>{/if}
	{#if !above}{@render menu()}{/if}
	{#if hint}<p class="hint">{t('mention_hint')}</p>{/if}
</div>
