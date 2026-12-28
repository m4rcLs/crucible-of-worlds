<script lang="ts">
	import { rise, still } from '#lib/client/motion.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { locale, t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import Linked from './Linked.svelte';
	import Write from './Write.svelte';

	/** Lobby chat, or the comments on one chronicle entry. */
	let { event = null, compact = false }: { event?: number | null; compact?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const list = $derived(lobby.chat.filter((x) => x.event === event));
	let text = $state('');
	let box = $state<HTMLElement>();
	let first = true;
	$effect(() => {
		void list.length;
		if (box && !compact) box.scrollTo({ top: box.scrollHeight, behavior: first || still() ? 'instant' : 'smooth' });
		first = false;
	});
	async function send(e: Event) {
		e.preventDefault();
		if (text.trim() && (await lobby.say(text, event))) text = '';
	}
</script>

<div class="flex min-h-0 flex-col {compact ? '' : 'h-full'}">
	<div
		bind:this={box}
		class="min-h-0 flex-1 space-y-2.5 {compact ? '' : 'scroll-y p-3'}"
		role="log"
		aria-label={t(event === null ? 'chat' : 'comments')}
	>
		{#each list as x (x.id)}
			<div class="group flex gap-2" in:rise>
				<Badge seat={s.seats[x.seat]} size={24} />
				<div class="min-w-0 flex-1">
					<p class="hint">
						<strong class="text-text">{s.seats[x.seat]?.name}</strong>
						{new Date(x.at).toLocaleString(locale(), {
							hour: '2-digit',
							minute: '2-digit',
							day: 'numeric',
							month: 'short'
						})}
						{#if x.seat === lobby.me || lobby.isHost}
							<button
								type="button"
								class="align-middle opacity-60 hover:opacity-100"
								aria-label={t('delete')}
								onclick={() => lobby.unsay(x.id)}
							>
								<Icon name="trash" size={14} />
							</button>
						{/if}
					</p>
					<p class="break-words whitespace-pre-line"><Linked text={x.text} /></p>
				</div>
			</div>
		{:else}
			{#if !compact}<p class="hint">{t('chat_empty')}</p>{/if}
		{/each}
	</div>
	{#if lobby.me}
		<form class="flex items-end gap-2 {compact ? 'mt-2' : 'border-line border-t p-2'}" onsubmit={send}>
			<Write
				bind:value={text}
				max={1000}
				line
				above
				placeholder={t(event === null ? 'chat_write' : 'comment_write')}
				label={t(event === null ? 'chat_write' : 'comment_write')}
			/>
			<button class="btn icon" aria-label={t('send')} disabled={!text.trim()}><Icon name="send" /></button>
		</form>
	{/if}
</div>
