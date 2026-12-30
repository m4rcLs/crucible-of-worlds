<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { api, getLobby } from '#lib/client/lobby.svelte.ts';
	import { prefs } from '#lib/client/prefs.svelte.ts';
	import { pushState, subscribe, unsubscribe } from '#lib/client/push.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { MAX_NPCS, MAX_PLAYERS, npcs } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import { DISCORD, discordUser, NOTICES } from '#lib/shared.ts';
	import Badge from './Badge.svelte';
	import DisplayChoices from './DisplayChoices.svelte';
	import Icon from './Icon.svelte';
	import Later from './Later.svelte';
	import LookPicker from './LookPicker.svelte';
	import Modal from './Modal.svelte';
	import NpcForm from './NpcForm.svelte';
	import PaperSeat from './PaperSeat.svelte';
	import PaletteLists from './PaletteLists.svelte';
	import SettingsEditor from './SettingsEditor.svelte';
	import Share from './Share.svelte';

	let { open = $bindable(true), tab = 'people' }: { open?: boolean; tab?: string } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const started = $derived(['playing', 'finished'].includes(s.phase));
	const tabs = $derived(
		['people', 'share', 'notify', 'palette', 'rules', 'display', 'world'].filter(
			// At a table with paper everyone is there, and the palette is a matter of talking.
			(x) => !s.paper || !['notify', 'palette'].includes(x)
		)
	);
	// svelte-ignore state_referenced_locally
	let now = $state(tab);

	let name = $state(lobby.seat?.name ?? '');
	let color = $state(lobby.seat?.color ?? '');
	let symbol = $state(lobby.seat?.symbol ?? '');
	let world = $state(lobby.s.name);
	/** Room for another NPC god. */
	const room = $derived(
		lobby.isLead && s.phase !== 'finished' && npcs(s).length < MAX_NPCS && lobby.members.length < MAX_PLAYERS
	);
	/** Has a player ever sat here? A place made for an NPC god has no private link. */
	const linked = (id: string) => !/^n\d+$/.test(id);
	/** The place an NPC god is about to take. Empty for a new one. */
	let npc = $state<string | null>(null);
	let link = $state<{ seat: string; url: string } | null>(null);
	let report = $state('');

	let push = $state<{ can: boolean; on: boolean; events: string[]; denied: boolean }>({
		can: false,
		on: false,
		events: [...NOTICES],
		denied: false
	});
	let hook = $state<{ active: boolean; events: string[] }>({
		active: false,
		events: ['turn', 'age', 'battle', 'catastrophe']
	});
	let address = $state('');
	/** The last digits of the own Discord ID, if this player wants to be mentioned. */
	let mention = $state<string | null>(null);
	let user = $state('');
	onMount(async () => {
		push = await pushState(lobby.id);
		const h = await api(`/api/l/${lobby.id}/webhook`).catch(() => null);
		if (h) hook = { active: h.active, events: h.active ? h.events : hook.events };
		mention = (await api(`/api/l/${lobby.id}/discord`).catch(() => null))?.end ?? null;
	});
	async function renew(seat: string) {
		const r = await api(`/api/l/${lobby.id}/link`, 'POST', { seat }).catch(() => null);
		if (r) link = { seat, url: `${location.origin}/l/${lobby.id}#k=${r.token}` };
	}
	async function togglePush(on: boolean) {
		const ok = on ? await subscribe(lobby.id, push.events) : await unsubscribe(lobby.id);
		if (!ok) toast(t('push_failed'), true);
		push = await pushState(lobby.id);
	}
	async function saveHook() {
		try {
			await api(`/api/l/${lobby.id}/webhook`, 'POST', { address, events: hook.events });
			hook.active = true;
			address = '';
			toast(t('saved'));
		} catch {
			toast(t('discord_failed'), true);
		}
	}
	async function dropHook() {
		await api(`/api/l/${lobby.id}/webhook`, 'DELETE').catch(() => {});
		hook.active = false;
	}
	async function saveMention() {
		if (!discordUser(user)) return toast(t('discord_me_bad'), true);
		try {
			mention = (await api(`/api/l/${lobby.id}/discord`, 'POST', { user })).end;
			user = '';
			toast(t('saved'));
		} catch (e: any) {
			toast(t(e.status === 429 ? 'too_fast' : 'discord_failed'), true);
		}
	}
	async function dropMention() {
		const r = await api(`/api/l/${lobby.id}/discord`, 'DELETE').catch(() => null);
		if (r) mention = null;
		else toast(t('offline'), true);
	}
	const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
	async function leave() {
		if (!confirm(t('leave_confirm'))) return;
		// Otherwise the news of leaving would reload this page on the way out.
		lobby.close();
		if (!(await lobby.run({ do: 'leave' })).ok) return lobby.connect();
		prefs.forget(lobby.id);
		goto('/');
	}
	async function erase() {
		if (prompt(t('delete_confirm', { name: s.name })) !== s.name) return;
		await api(`/api/l/${lobby.id}`, 'DELETE').catch(() => toast(t('offline'), true));
	}
	async function send() {
		await api(`/api/l/${lobby.id}/report`, 'POST', { reason: report }).catch(() => {});
		report = '';
		toast(t('report_sent'));
	}
</script>

<Modal bind:open title={s.name} wide>
	<div class="mb-5 flex flex-wrap gap-1.5" role="tablist">
		{#each tabs as x (x)}<button
				type="button"
				role="tab"
				class="btn small"
				aria-selected={now === x}
				onclick={() => (now = x)}
			>
				{t(`menu_${x}`)}
			</button>{/each}
	</div>

	{#if now === 'people'}
		<ul class="space-y-2">
			{#each Object.values(s.seats) as p (p.id)}
				<li class="well flex flex-wrap items-center gap-2 p-2.5" class:opacity-60={p.removed && npc !== p.id}>
					<Badge seat={p} />
					<span class="min-w-32 flex-1">
						<strong>{p.name}</strong>
						<span class="hint block">
							{[
								p.id === s.host && t('host'),
								p.id === s.gm && t('gm'),
								p.removed
									? t('left')
									: p.table
										? t('paper_table')
										: p.npc
											? `${t('npc')}, ${t(`temper_${p.npc.temper}`)}`
											: lobby.present.includes(p.id)
												? t('online')
												: t('away'),
								p.muted && t('muted')
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
					</span>
					{#if room && p.removed}
						<button
							type="button"
							class="btn small"
							aria-expanded={npc === p.id}
							onclick={() => (npc = npc === p.id ? null : p.id)}
						>
							<Icon name="god" size={16} />{t('npc_hand')}
						</button>
					{/if}
					{#if lobby.isHost && p.npc && !p.removed}
						<button
							type="button"
							class="btn small bad"
							onclick={() => confirm(t('kick_confirm', { name: p.name })) && lobby.run({ do: 'kick', seat: p.id })}
						>
							{t('kick')}
						</button>
					{:else if lobby.isHost && p.id !== lobby.me}
						{#if linked(p.id) && !p.table}<button type="button" class="btn small" onclick={() => renew(p.id)}>
								<Icon name="link" size={16} />{t('link_new')}
							</button>{/if}
						{#if !p.removed}
							{#if !p.table}<button
									type="button"
									class="btn small"
									onclick={() => lobby.run({ do: 'mute', seat: p.id, on: !p.muted })}
								>
									<Icon name={p.muted ? 'sound' : 'mute'} size={16} />{t(p.muted ? 'unmute' : 'mute')}
								</button>
								<button type="button" class="btn small" onclick={() => lobby.run({ do: 'host', seat: p.id })}>
									{t('make_host')}
								</button>{/if}
							<button
								type="button"
								class="btn small bad"
								onclick={() => confirm(t('kick_confirm', { name: p.name })) && lobby.run({ do: 'kick', seat: p.id })}
							>
								{t('kick')}
							</button>
						{/if}
					{:else if !lobby.isHost && !s.paper && !p.removed && !p.npc && p.id !== s.host}
						<button
							type="button"
							class="btn small"
							onclick={() => lobby.run({ do: 'propose', subject: { k: 'host', seat: p.id } })}
						>
							{t('propose_host')}
						</button>
					{/if}
					{#if npc === p.id && room && p.removed}
						<div class="w-full"><NpcForm seat={p.id} ondone={() => (npc = null)} /></div>
					{/if}
					{#if link?.seat === p.id}
						<div class="w-full">
							<p class="hint">{t(p.removed ? 'link_takeover' : 'link_for', { name: p.name })}</p>
							<input
								class="field font-mono text-sm"
								readonly
								value={link.url}
								aria-label={t('private_link')}
								onfocus={(e) => e.currentTarget.select()}
							/>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		{#if s.paper && lobby.isLead && s.phase !== 'finished' && lobby.members.length < MAX_PLAYERS}<div class="mt-3">
				<PaperSeat />
			</div>{/if}
		{#if room}
			<div class="mt-3">
				{#if npc === ''}<NpcForm ondone={() => (npc = null)} />
				{:else}<button type="button" class="btn small" onclick={() => (npc = '')}>
						<Icon name="plus" size={16} />{t('npc_add')}
					</button>{/if}
			</div>
		{/if}
		{#if lobby.isLead}
			<label class="mt-4 flex items-center gap-2.5">
				<input
					type="checkbox"
					class="accent-accent size-5"
					checked={s.locked}
					onchange={(e) => lobby.run({ do: 'lock', on: e.currentTarget.checked })}
				/>{t('lock_note')}
			</label>
		{/if}
		<details class="border-line mt-5 border-t pt-3">
			<summary class="font-serif text-lg font-semibold">{t('your_profile')}</summary>
			<label class="label mt-3" for="mn">{t('your_name')}</label>
			<input id="mn" class="field" bind:value={name} maxlength="30" />
			<LookPicker bind:color bind:symbol taken={lobby.members.filter((p) => p.id !== lobby.me).map((p) => p.color)} />
			<button type="button" class="btn main mt-3" onclick={() => lobby.run({ do: 'profile', name, color, symbol })}>
				{t('save')}
			</button>
		</details>
	{:else if now === 'share'}
		<Share />
	{:else if now === 'notify'}
		<h3>{t('push')}</h3>
		<p class="hint mb-3">{t(push.denied ? 'push_denied' : push.can ? 'push_note' : 'push_cannot')}</p>
		{#if push.can}
			{#each NOTICES as n (n)}
				<label class="flex min-h-9 items-center gap-2.5">
					<input
						type="checkbox"
						class="accent-accent size-5"
						checked={push.events.includes(n)}
						onchange={() => ((push.events = flip(push.events, n)), push.on && togglePush(true))}
					/>{t(`notice_${n}`)}
				</label>
			{/each}
			<button type="button" class="btn main mt-3" onclick={() => togglePush(!push.on)}>
				<Icon name="bell" />{t(push.on ? 'push_off' : 'push_on')}
			</button>
		{/if}
		<section class="border-line mt-6 border-t pt-4">
			<h3>Discord</h3>
			<p class="hint mb-3">{t(hook.active ? 'discord_active' : 'discord_note')}</p>
			{#if lobby.isHost}
				<div class="grid sm:grid-cols-2">
					{#each DISCORD as n (n)}
						<label class="flex min-h-9 items-center gap-2.5">
							<input
								type="checkbox"
								class="accent-accent size-5"
								checked={hook.events.includes(n)}
								onchange={() => (hook.events = flip(hook.events, n))}
							/>{t(`discord_${n}`)}
						</label>
					{/each}
				</div>
				<label class="label mt-3" for="dh">{t('discord_address')}</label>
				<input
					id="dh"
					class="field"
					bind:value={address}
					type="url"
					autocomplete="off"
					placeholder={hook.active ? t('discord_keep') : 'https://discord.com/api/webhooks/…'}
				/>
				<div class="mt-3 flex gap-2">
					<button type="button" class="btn main" disabled={!address && !hook.active} onclick={saveHook}>
						{t('save')}
					</button>
					{#if hook.active}<button type="button" class="btn bad" onclick={dropHook}>{t('remove')}</button>{/if}
				</div>
			{:else if !hook.active}<p class="hint">{t('discord_host')}</p>{/if}
			{#if hook.active || mention}
				<h4 class="mt-5 font-semibold">{t('discord_me')}</h4>
				{#if mention}
					<p class="my-2">{t('discord_me_on', { end: mention })}</p>
					{#if !hook.events.includes('turn')}<p class="hint mb-2">{t('discord_me_quiet')}</p>{/if}
					<button type="button" class="btn bad" onclick={dropMention}>{t('remove')}</button>
				{:else}
					<p class="hint">{t('discord_me_note')} <a href="/privacy">{t('privacy')}</a></p>
					<label class="label mt-3" for="du">{t('discord_me_label')}</label>
					<div class="flex gap-2">
						<input
							id="du"
							class="field"
							bind:value={user}
							inputmode="numeric"
							autocomplete="off"
							maxlength="30"
							aria-describedby="du-how"
						/>
						<button type="button" class="btn main shrink-0" disabled={!user.trim()} onclick={saveMention}>
							<Icon name="bell" />{t('discord_me')}
						</button>
					</div>
					<p id="du-how" class="hint mt-2">{t('discord_me_how')}</p>
				{/if}
			{/if}
		</section>
	{:else if now === 'palette'}
		<p class="hint mb-3">{t('palette_later')}</p>
		<PaletteLists edit={started} />
	{:else if now === 'display'}
		<DisplayChoices />
	{:else if now === 'rules'}
		<SettingsEditor readonly={(s.paper || !started) && !lobby.isLead} propose={started && !s.paper} />
	{:else}
		{#if lobby.isLead}
			<label class="label" for="wn">{t('world_name')}</label>
			<div class="mb-6 flex gap-2">
				<input id="wn" class="field" bind:value={world} maxlength="60" />
				<button
					type="button"
					class="btn"
					disabled={!world.trim() || world === s.name}
					onclick={() => lobby.run({ do: 'rename', name: world })}
				>
					{t('save')}
				</button>
			</div>
		{/if}
		<div class="flex flex-wrap gap-2">
			<a class="btn" href="/"><Icon name="home" />{t('home')}</a>
			<button type="button" class="btn" onclick={() => confirm(t('forget_confirm')) && lobby.run({ do: 'forget' })}>
				{t('forget_name')}
			</button>
			<button type="button" class="btn bad" onclick={leave}>{t('leave')}</button>
			{#if lobby.isHost}<button type="button" class="btn bad" onclick={erase}>
					<Icon name="trash" />{t('delete_world')}
				</button>{/if}
		</div>
		{#if lobby.isLead && lobby.pictures.site}
			<label class="mt-5 flex items-center gap-2.5">
				<input
					type="checkbox"
					class="accent-accent size-5"
					checked={lobby.pictures.on}
					onchange={(e) =>
						api(`/api/l/${lobby.id}/pictures`, 'POST', { on: e.currentTarget.checked }).catch(() =>
							toast(t('offline'), true)
						)}
				/>{t('pictures_allow')}
			</label>
		{/if}
		<p class="hint mt-3">{t('retention_note')}</p>
		{#if started && s.map}<div class="border-line mt-6 border-t pt-4"><Later /></div>{/if}
		<details class="border-line mt-6 border-t pt-3">
			<summary>{t('report')}</summary>
			<p class="hint my-2">{t('report_note')}</p>
			<textarea class="field" bind:value={report} maxlength="2000" aria-label={t('report')}></textarea>
			<button type="button" class="btn mt-2" disabled={!report.trim()} onclick={send}>
				<Icon name="flag" size={16} />{t('send')}
			</button>
		</details>
	{/if}
</Modal>
