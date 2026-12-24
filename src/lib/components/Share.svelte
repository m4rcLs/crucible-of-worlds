<script lang="ts">
	import { onMount } from 'svelte';
	import { renderSVG } from 'uqr';
	import { api, getLobby } from '#lib/client/lobby.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';

	/** Invitation, private link and read-only link. */
	let { part = 'all' }: { part?: 'invite' | 'all' } = $props();
	const lobby = getLobby();
	const invite = `${location.origin}/l/${lobby.id}`;
	const qr = 'data:image/svg+xml;utf8,' + encodeURIComponent(renderSVG(invite, { border: 2 }));
	let token = $state('');
	let read = $state<string | null>(null);
	let seen = $state(false);
	const mine = $derived(`${invite}#k=${token}`);
	const view = $derived(read ? `${location.origin}/w/${read}` : '');
	const early = $derived(!['playing', 'finished'].includes(lobby.s.phase));
	onMount(async () => {
		if (part === 'all') {
			const r = await api(`/api/l/${lobby.id}/link`).catch(() => ({}));
			token = r.token ?? '';
			read = r.read ?? null;
		}
	});
	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			toast(t('copied'));
		} catch {
			toast(t('copy_failed'), true);
		}
	}
	async function setRead(on: boolean) {
		read = (await api(`/api/l/${lobby.id}/link`, 'POST', { read: on }).catch(() => ({ read }))).read;
	}
	async function renew() {
		token = (await api(`/api/l/${lobby.id}/link`, 'POST', {}).catch(() => ({ token }))).token;
		toast(t('link_renewed'));
	}
</script>

{#snippet line(text: string, name: string, hidden = false)}
	<div class="flex gap-2">
		<input
			class="field font-mono text-sm"
			readonly
			value={hidden ? '••••••••••••••••••••' : text}
			aria-label={name}
			onfocus={(e) => e.currentTarget.select()}
		/>
		<button
			type="button"
			class="btn icon"
			aria-label="{t('copy')}: {name}"
			title={t('copy')}
			onclick={() => copy(text)}
		>
			<Icon name="copy" />
		</button>
	</div>
{/snippet}

<section>
	<h3 class="mb-2">{t('invite')}</h3>
	<div class="flex flex-wrap gap-4">
		<img src={qr} alt={t('qr')} class="size-32 rounded-lg bg-white" />
		<div class="min-w-52 flex-1 space-y-2">
			{@render line(invite, t('invite_link'))}
			{#if early && lobby.code}
				<p>{t('code')}: <strong class="font-mono text-xl tracking-widest">{lobby.code}</strong></p>
			{/if}
			<p class="hint">{t(lobby.s.locked ? 'invite_locked' : 'invite_note')}</p>
		</div>
	</div>
</section>
{#if part === 'all'}
	<section class="mt-6">
		<h3 class="mb-1">{t('private_link')}</h3>
		<p class="hint mb-2">{t('private_link_note')}</p>
		{@render line(mine, t('private_link'), !seen)}
		<div class="mt-2 flex flex-wrap gap-2">
			<button type="button" class="btn small" onclick={() => (seen = !seen)}>
				<Icon name="eye" size={16} />{t(seen ? 'hide' : 'show')}
			</button>
			<button type="button" class="btn small" onclick={renew}>
				<Icon name="refresh" size={16} />{t('link_renew')}
			</button>
		</div>
	</section>
	{#if lobby.isHost || read}
		<section class="mt-6">
			<h3 class="mb-1">{t('read_link')}</h3>
			<p class="hint mb-2">{t('read_link_note')}</p>
			{#if read}{@render line(view, t('read_link'))}{/if}
			{#if lobby.isHost}<button type="button" class="btn small mt-2" onclick={() => setRead(!read)}>
					{t(read ? 'read_link_off' : 'read_link_on')}
				</button>{/if}
		</section>
	{/if}
{/if}
