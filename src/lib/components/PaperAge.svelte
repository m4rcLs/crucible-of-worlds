<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { godName } from '#lib/content/house.ts';
	import { reward, share } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Modal from './Modal.svelte';
	import Points from './Points.svelte';
	/** The end of an age. With secret gods, everyone turns over the card and says who they were. */
	let { onclose }: { onclose: () => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const last = $derived(s.age === 2);
	const marks = $derived(s.paper?.marks ?? []);
	const list = $derived(lobby.members.filter((p) => p.inGame));
	let gods = $state<Record<string, string>>({});
	let open = $state(true);
	async function go() {
		const shown = Object.fromEntries(
			Object.entries(gods)
				.filter(([, v]) => v !== '')
				.map(([k, v]) => [k, Number(v)])
		);
		if ((await lobby.run({ do: 'age', gods: shown })).ok) open = false;
	}
</script>

<Modal bind:open title={t(last ? 'paper_end' : 'paper_age')} {onclose}>
	<p>{t(last ? 'paper_end_text' : 'paper_age_text')}</p>
	{#if s.settings.rules.gods}
		<p class="hint mt-2 mb-3">{t('paper_gods_text')}</p>
		<ul class="space-y-2">
			{#each list as p (p.id)}
				{@const god = gods[p.id] ?? ''}
				<li class="well flex flex-wrap items-center gap-2 p-2.5">
					<Badge seat={p} size={28} /><strong class="min-w-24 flex-1">{p.name}</strong>
					<select
						class="field !w-auto max-w-full"
						value={god}
						aria-label="{t('paper_god_of')}: {p.name}"
						onchange={(e) => (gods[p.id] = e.currentTarget.value)}
					>
						<option value="">{t('paper_no_god')}</option>
						{#each marks as m, i (i)}<option
								value={String(i)}
								disabled={Object.entries(gods).some(([k, v]) => k !== p.id && v === String(i))}
							>
								{godName(s.age, i)} ({m})
							</option>{/each}
					</select>
					{#if god !== ''}<strong class="min-w-16 text-right whitespace-nowrap">
							{#if last}{t('sentence_n', { n: share(marks[Number(god)], list.length) })}
							{:else}<Points n="+{reward(marks[Number(god)], list.length)}" />{/if}
						</strong>{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#snippet footer()}<button type="button" class="btn main" disabled={lobby.busy} onclick={go}>
			{t(last ? 'paper_end' : 'paper_age')}
		</button>{/snippet}
</Modal>
