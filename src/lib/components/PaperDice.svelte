<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Dice from './Dice.svelte';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	/** Takes over the dice from the table. What is left empty, the app rolls. */
	let { onclose }: { onclose: () => void } = $props();
	const lobby = getLobby();
	let open = $state(true);
	const all = $derived(lobby.members.filter((p) => p.id !== lobby.s.gm));
	let vals = $state<Record<string, number>>({});
	let chosen = $state('');
	const at = (seat: string, part: string, depth: number, i: number) => `${seat}.${part}.${depth}.${i}`;
	/** Rolls for the order. Those who tie roll again, as far as the dice are known. */
	const starts = $derived.by(() => {
		const out: string[][] = [];
		const sort = (group: string[], depth: number) => {
			if (group.length < 2 || depth > 20) return;
			(out[depth] ??= []).push(...group);
			const by = new Map<number, string[]>();
			for (const id of group) {
				const [a, b] = [0, 1].map((i) => vals[at(id, 'start', depth, i)]);
				if (!a || !b) return;
				by.set(a + b, [...(by.get(a + b) ?? []), id]);
			}
			for (const g of by.values()) sort(g, depth + 1);
		};
		sort(
			all.map((p) => p.id),
			0
		);
		return out;
	});
	const slots = $derived([
		...all.flatMap((p) => [0, 1].map((i) => at(p.id, 'dice', 0, i))),
		...starts.flatMap((ids, depth) => ids.flatMap((id) => [0, 1].map((i) => at(id, 'start', depth, i))))
	]);
	const next = $derived(slots.find((x) => !vals[x]) ?? '');
	const now = $derived(slots.includes(chosen) ? chosen : next);
	const filled = $derived(slots.filter((x) => vals[x]).length);
	function put(n: number) {
		if (!now) return;
		vals[now] = n;
		chosen = '';
	}
	function back() {
		const last = now && vals[now] ? now : slots[(now ? slots.indexOf(now) : slots.length) - 1];
		if (!last) return;
		delete vals[last];
		chosen = last;
	}
	function key(e: KeyboardEvent) {
		if (/^[1-6]$/.test(e.key)) put(Number(e.key));
		else if (e.key === 'Backspace') back();
		else return;
		e.preventDefault();
	}
	async function send() {
		const pair = (id: string, part: string, depth: number) => [0, 1].map((i) => vals[at(id, part, depth, i)] ?? null);
		const rolls = Object.fromEntries(
			all.map((p) => [
				p.id,
				{ dice: pair(p.id, 'dice', 0), start: starts.map((_, depth) => pair(p.id, 'start', depth)) }
			])
		);
		if ((await lobby.run({ do: 'dice', rolls })).ok) open = false;
	}
</script>

<svelte:window onkeydown={key} />

{#snippet slot(p: { id: string; name: string }, part: 'dice' | 'start', depth: number)}
	{#each [0, 1] as i (i)}
		{@const id = at(p.id, part, depth, i)}
		<button
			type="button"
			class={['slot', { now: now === id }]}
			aria-pressed={now === id}
			aria-label="{p.name}, {t(part === 'dice' ? 'points' : 'paper_order')}, {t('paper_die', {
				n: depth * 2 + i + 1
			})}: {vals[id] ?? t('paper_empty')}"
			onclick={() => (chosen = id)}
		>
			{#if vals[id]}<Dice values={[vals[id]]} size={34} quiet />{/if}
		</button>
	{/each}
{/snippet}

<Modal bind:open title={t('dice')} {onclose} wide>
	<p class="hint mb-3">{t('paper_dice_how')}</p>
	<table class="w-full">
		<thead>
			<tr class="text-left">
				<th class="pb-1"><span class="sr-only">{t('player')}</span></th>
				<th class="pb-1">{t('points')}</th>
				{#if all.length > 1}<th class="pb-1">{t('paper_order')}</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each all as p (p.id)}
				<tr class="border-line border-t">
					<th scope="row" class="max-w-0 py-1.5 pr-2 text-left font-normal sm:w-2/5">
						<span class="flex items-center gap-2 text-lg">
							<Badge seat={p} size={28} /><span class="truncate max-sm:sr-only">{p.name}</span>
						</span>
					</th>
					<td class="py-1.5 pr-3 whitespace-nowrap">{@render slot(p, 'dice', 0)}</td>
					{#if all.length > 1}
						<td class="py-1.5">
							{#each starts as ids, depth (depth)}{#if ids.includes(p.id)}<div class="whitespace-nowrap">
										{@render slot(p, 'start', depth)}
									</div>{/if}{/each}
						</td>
					{/if}
				</tr>
			{/each}
		</tbody>
	</table>
	{#if starts.length > 1}<p class="hint mt-2" role="status">{t('paper_tie')}</p>{/if}
	{#snippet footer()}
		<div class="flex w-full flex-wrap items-center gap-2">
			<div class="flex flex-1 flex-wrap gap-1.5" role="group" aria-label={t('paper_pad')}>
				{#each [1, 2, 3, 4, 5, 6] as n (n)}<button
						type="button"
						class="btn icon !size-12"
						aria-label={String(n)}
						disabled={!now}
						onclick={() => put(n)}
					>
						<Dice values={[n]} size={34} quiet />
					</button>{/each}
				<button type="button" class="btn icon !size-12" aria-label={t('paper_back')} disabled={!filled} onclick={back}>
					<Icon name="undo" />
				</button>
			</div>
			<button type="button" class="btn main min-h-12" disabled={lobby.busy} onclick={send}>
				{#if filled < slots.length}<Icon name="dice" />{t(filled ? 'paper_roll_rest' : 'paper_roll_all')}
				{:else}<Icon name="check" />{t('paper_dice_done')}{/if}
			</button>
		</div>
	{/snippet}
</Modal>

<style>
	.slot {
		display: inline-grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		margin-right: 0.25rem;
		vertical-align: middle;
		border: 1.5px dashed var(--line);
		border-radius: 0.6rem;
	}
	.now {
		border: 2px solid var(--accent);
		background: color-mix(in oklab, transparent, var(--accent) 14%);
	}
</style>
