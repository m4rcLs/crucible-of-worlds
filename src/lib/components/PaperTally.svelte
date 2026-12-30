<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { godName } from '#lib/content/house.ts';
	import { GODS } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	/** The tally sheet: a tap adds what a god gets for one event. Who is which god stays on the cards. */
	let { edit = false }: { edit?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const marks = $derived(s.paper?.marks ?? []);
	const mark = (god: number, by: number) => lobby.run({ do: 'mark', god, by });
</script>

<section aria-label={t('table_tally')}>
	<h3 class="mb-1 flex items-center gap-2 text-xl"><Icon name="god" />{t('table_tally')}</h3>
	<p class="hint mb-2">{t('paper_tally_text')}</p>
	<ul>
		{#each marks as n, i (i)}
			<li class="border-line flex items-center gap-2 border-t py-1">
				<span class="min-w-0 flex-1 leading-tight">
					<strong class="font-serif text-lg">{godName(s.age, i)}</strong>
					<span class="hint block">{t(`god_${s.age}_${i}_f`)}</span>
				</span>
				{#if edit}<button
						type="button"
						class="btn small icon ghost"
						aria-label="{t('paper_mark_less')}: {godName(s.age, i)}"
						disabled={!n || lobby.busy}
						onclick={() => mark(i, -1)}
					>
						<Icon name="minus" size={16} />
					</button>{/if}
				<strong class="w-8 text-center font-serif text-2xl tabular-nums">{n}</strong>
				{#if edit}<button
						type="button"
						class="btn min-w-14"
						aria-label="{t('marks_n', { n: GODS[s.age][i].marks })}: {godName(s.age, i)}"
						disabled={lobby.busy}
						onclick={() => mark(i, GODS[s.age][i].marks)}
					>
						+{GODS[s.age][i].marks}
					</button>{/if}
			</li>
		{/each}
	</ul>
</section>
