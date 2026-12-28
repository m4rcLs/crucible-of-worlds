<script lang="ts">
	import { untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { rise, unfold } from '#lib/client/motion.ts';
	import { entry } from '#lib/client/points.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { getTool } from '#lib/client/tool.svelte.ts';
	import { sentence } from '#lib/content/chronicle.ts';
	import { question, type Question } from '#lib/content/questions.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import Say from './Say.svelte';
	import Write from './Write.svelte';
	/** One optional question about what just happened. The answer becomes the story of that entry. */
	let {
		wait = false,
		busy = $bindable(false),
		onask
	}: { wait?: boolean; busy?: boolean; onask?: () => void } = $props();
	const lobby = getLobby();
	const tool = getTool();
	let now = $state.raw<Question | null>(null);
	let open = $state(false);
	let text = $state('');
	/** Rounds in which this player was already asked, about own deeds and about those of others. */
	let last = { own: '', foreign: '' };
	$effect(() => {
		const fresh = lobby.fresh;
		untrack(() => {
			// Something may have been taken back.
			if (now && !lobby.log.some((e) => e.seq === now!.e.seq)) now = null;
			if (!prefs.questions || !lobby.me || open) return;
			const q = question(lobby.s, fresh, lobby.me, (k) => prefs.asked.includes(`${lobby.id}:${k}`));
			const round = `${lobby.s.age}:${lobby.s.round}`;
			const side = q?.foreign ? 'foreign' : 'own';
			if (!q || last[side] === round) return;
			last[side] = round;
			prefs.ask(`${lobby.id}:${q.key}`);
			now = q;
			text = '';
			onask?.();
		});
	});
	$effect(() => {
		busy = !!now && open && !tool.key;
	});
	const close = () => ((now = null), (open = false));
	async function save() {
		if (!text.trim() || !now) return close();
		if ((await lobby.run({ do: 'story', seq: now.e.seq, text, ask: now.key })).ok) {
			toast(t('ask_thanks'));
			close();
		}
	}
</script>

{#if now && !tool.key && (open || !wait)}
	<section
		class="card high absolute bottom-3 left-3 z-10 w-[min(24rem,calc(100%-5.5rem))] p-3"
		aria-label={t('questions')}
		transition:rise
	>
		<div class="flex items-start gap-2">
			<button type="button" class="min-w-0 flex-1 text-left" aria-expanded={open} onclick={() => (open = true)}>
				<span class="hint block truncate"><Say text={sentence(entry(now.e), lobby.s)} /></span>
				<span class="font-serif text-lg leading-snug font-semibold">{t(now.key)}</span>
				{#if !open}<span class="text-accent block text-sm underline">{t('ask_answer')}</span>{/if}
			</button>
			<button type="button" class="btn icon small ghost" aria-label={t('close')} onclick={close}>
				<Icon name="close" size={16} />
			</button>
		</div>
		{#if open}
			<form
				class="mt-2 space-y-2"
				transition:unfold
				onsubmit={(e) => {
					e.preventDefault();
					void save();
				}}
			>
				<Write bind:value={text} max={4000} label={t(now.key)} focus above hint />
				<div class="flex items-center gap-3">
					<button type="submit" class="btn small main" disabled={!text.trim()}>{t('save')}</button>
					<button
						type="button"
						class="hint underline"
						onclick={() => ((prefs.questions = false), prefs.save(), close(), toast(t('ask_off')))}
					>
						{t('ask_never')}
					</button>
				</div>
			</form>
		{/if}
	</section>
{/if}
