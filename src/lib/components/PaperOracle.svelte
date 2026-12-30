<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { find, priceOf } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import { lineName } from '#lib/content/rolls.ts';
	import { FIRST, oracle, ROLLS, type Deed } from '#lib/npc/rolls.ts';
	import Modal from './Modal.svelte';
	import PaperRows from './PaperRows.svelte';
	import Points from './Points.svelte';
	/** Two dice say what an NPC god does. */
	let { seat, onclose, onpick }: { seat: string; onclose: () => void; onpick: (deed: Deed) => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const p = $derived(s.seats[seat]);
	const temper = $derived(p.npc!.temper);
	let open = $state(true);
	let dice = $state<number[] | null>(null);
	let found = $state.raw<ReturnType<typeof oracle> | undefined>(undefined);
	let sum = $state(0);
	const word = (x: Deed['target']) => (x ? find(s, x)?.name : '');
</script>

<Modal bind:open wide title="{p.name} · {t(`temper_${temper}`)}" {onclose}>
	<PaperRows
		rows={ROLLS[temper][s.age].map((x) => lineName(x))}
		picked={found ? found.at : null}
		{dice}
		onpick={(n, two) => ((sum = n), (dice = two), (found = oracle(s, seat, n, Math.random)))}
	/>
	{#snippet footer()}
		<div class="mr-auto min-w-0 self-center" role="status">
			{#if found}
				<strong class="text-lg">
					{lineName(ROLLS[temper][s.age][found.at])}{#if found.deed.target}: {word(found.deed.target)}{/if}
					{#if found.deed.other}– {word(found.deed.other)}{/if}
				</strong>
				{#if found.at !== sum - FIRST}<span class="hint block">{t('paper_line_next')}</span>{/if}
			{:else if found === null}{t('paper_line_none', { name: p.name })}
			{:else}<span class="hint">{t('paper_oracle_text')}</span>{/if}
		</div>
		{#if found}<button type="button" class="btn main" onclick={() => onpick(found!.deed)}>
				{t('paper_go')} · <Points n={priceOf(s, found.deed.key)} />
			</button>{/if}
	{/snippet}
</Modal>
