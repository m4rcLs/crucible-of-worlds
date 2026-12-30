<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { godName, godTitle } from '#lib/content/house.ts';
	import { teller } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Linked from './Linked.svelte';
	import Reveal from './Reveal.svelte';
	import Write from './Write.svelte';
	/** After the last age the gods tell, one after the other, how the world goes on. */
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const told = $derived(lobby.log.filter((e) => e.type === 'epilogue'));
	const shown = $derived(lobby.log.findLast((e) => e.type === 'gods' && e.age === 2));
	const now = $derived(teller(s));
	/** At a table with paper, whoever leads the world writes down what the others say. */
	const mine = $derived(!!now && (now.seat === lobby.me || (!!s.paper && lobby.isLead)));
	let lines = $state(['', '', '']);
	async function tell(e: SubmitEvent) {
		e.preventDefault();
		if ((await lobby.run({ do: 'epilogue', lines: lines.slice(0, now?.say) })).ok) lines = ['', '', ''];
	}
</script>

<div class="space-y-6 p-4">
	{#if told.length}
		<section class="space-y-4">
			{#each told as e (e.seq)}
				<blockquote>
					<p class="font-serif text-lg whitespace-pre-line"><Linked text={e.data.story} /></p>
					<p class="hint mt-1 flex items-center gap-1.5">
						<Badge seat={s.seats[e.seat ?? '']} size={18} />{s.seats[e.seat ?? '']?.name}, {godTitle(2, e.data.god)}
					</p>
				</blockquote>
			{/each}
		</section>
	{/if}
	{#if now}
		<section class="card p-4">
			{#if mine}
				{#if now.seat !== lobby.me}<p class="mb-1 flex items-center gap-2 text-lg">
						<Badge seat={s.seats[now.seat]} size={24} />{s.seats[now.seat]?.name}
					</p>{/if}
				<h2 class="mb-1">{t('epilogue_as', { name: godName(2, now.god) })}</h2>
				<p class="font-serif italic">{t(`god_2_${now.god}_c`)}.</p>
				<p class="hint mt-2">{t('epilogue_rule')}</p>
				<form class="mt-3 space-y-2" onsubmit={tell}>
					{#each { length: now.say }, i (i)}
						<Write
							bind:value={lines[i]}
							max={400}
							label={t('epilogue_sentence', { n: i + 1 })}
							placeholder={t('epilogue_sentence', { n: i + 1 })}
						/>
					{/each}
					<div class="flex flex-wrap gap-2">
						<button class="btn main" disabled={lobby.busy || !lines.slice(0, now.say).some((x) => x.trim())}>
							{t('epilogue_send')}
						</button>
						<button type="button" class="btn" onclick={() => lobby.run({ do: 'epilogue', skip: true })}>
							{t('epilogue_pass')}
						</button>
					</div>
				</form>
			{:else}
				<p>{t('epilogue_wait', { name: s.seats[now.seat]?.name ?? '' })}</p>
				<p class="hint mt-1">{t('epilogue_text')}</p>
				{#if lobby.isLead}<button
						type="button"
						class="btn small mt-2"
						onclick={() =>
							confirm(t('skip_confirm', { name: s.seats[now.seat]?.name ?? '' })) &&
							lobby.run({ do: 'epilogue', skip: true })}
					>
						{t('skip')}
					</button>{/if}
			{/if}
		</section>
	{/if}
	{#if shown}
		<section>
			<h2 class="mb-2">{t('gods_title')}</h2>
			<Reveal of={shown} />
		</section>
	{/if}
	{#if Object.keys(s.prophecies).length}
		<section>
			<h2 class="mb-2">{t('prophecies')}</h2>
			<ul class="space-y-1.5">
				{#each Object.values(s.prophecies) as p (p.id)}<li class="well p-2.5">
						<p class="font-serif italic">{p.text}</p>
						<p class="hint">{s.seats[p.by]?.name}{p.done ? ` · ${t('prophecy_done')}` : ''}</p>
					</li>{/each}
			</ul>
		</section>
	{/if}
</div>
