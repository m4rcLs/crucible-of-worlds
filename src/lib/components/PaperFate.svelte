<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import { EVENT_FROM, EVENTS, FIRST, QUIET, ward } from '#lib/npc/rolls.ts';
	import Icon from './Icon.svelte';
	import Dice from './Dice.svelte';
	import Modal from './Modal.svelte';
	import PaperRows from './PaperRows.svelte';
	import Points from './Points.svelte';
	/** The Director on paper: does something happen in this round, and what? */
	let { onclose }: { onclose: () => void } = $props();
	const lobby = getLobby();
	const id = $props.id();
	const s = $derived(lobby.s);
	const rows = $derived(EVENTS[s.age as 0]);
	const quiet = $derived(
		s.ageRound > 2 &&
			!lobby.log.some((e) => ['chance', 'chanceStopped'].includes(e.type) && e.age === s.age && e.round === s.round - 1)
	);
	const from = $derived(EVENT_FROM - (quiet ? QUIET : 0));
	let open = $state(true);
	let first = $state<number[] | null>(null);
	const calm = $derived(!!first && first[0] + first[1] < from);
	let stage = $state<'if' | 'what'>('if');
	let at = $state<number | null>(null);
	let dice = $state<number[] | null>(null);
	let where = $state('');
	let by = $state('');
	const event = $derived(at === null ? null : rows[at]);
	const die = () => 1 + Math.floor(Math.random() * 6);
	async function save() {
		if ((await lobby.run({ do: 'happen', what: 'chance', key: event, where, by: by || undefined })).ok) open = false;
	}
</script>

<Modal bind:open wide title={t('paper_fate')} {onclose}>
	{#if stage === 'if'}
		<p>{t('paper_fate_if', { n: from })}</p>
		{#if quiet}<p class="hint mt-1">{t('paper_fate_quiet', { n: QUIET })}</p>{/if}
		<div class="mt-4 flex flex-wrap items-center gap-3">
			<button type="button" class="btn main" onclick={() => (first = [die(), die()])}>
				<Icon name="dice" />{t('paper_app_rolls')}
			</button>
			{#if first}{#key first}<Dice values={first} size={34} />{/key}
				<strong role="status">{t(calm ? 'paper_fate_calm' : 'paper_fate_now')}</strong>{/if}
		</div>
	{:else}
		<PaperRows
			rows={rows.map((x) => t(`omen_${x}_t`))}
			picked={at}
			{dice}
			onpick={(n, two) => ((at = n - FIRST), (dice = two))}
		/>
		{#if event}
			<div class="well mt-4 space-y-3 p-3">
				<p class="text-lg" role="status"><strong>{t(`omen_${event}_t`)}.</strong> {t(`omen_${event}_e`)}</p>
				<label class="block">
					<span class="label">{t('place')}<span class="text-muted font-normal">&nbsp;· {t('optional')}</span></span>
					<input class="field" bind:value={where} maxlength="120" placeholder={t('paper_where_eg')} />
				</label>
				<div>
					<label class="label" for={id}>{t('omen_prevent')} · <Points n={ward(event)} /></label>
					<select {id} class="field" bind:value={by}>
						<option value="">{t('paper_nobody')}</option>
						{#each lobby.members as p (p.id)}<option value={p.id}>{p.name} ({p.power})</option>{/each}
					</select>
				</div>
			</div>
		{/if}
	{/if}
	{#snippet footer()}
		{#if stage === 'if'}
			<button type="button" class="btn {calm ? 'main' : ''}" onclick={() => (open = false)}>
				{t('paper_fate_none')}
			</button>
			<button type="button" class="btn {first && !calm ? 'main' : ''}" onclick={() => (stage = 'what')}>
				{t('paper_fate_which')}
			</button>
		{:else}<button type="button" class="btn main" disabled={!event || lobby.busy} onclick={save}>
				<Icon name="check" />{t(by ? 'omen_prevent' : 'paper_record')}
			</button>{/if}
	{/snippet}
</Modal>
