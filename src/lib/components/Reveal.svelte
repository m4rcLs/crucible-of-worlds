<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { godTitle } from '#lib/content/house.ts';
	import { t } from '#lib/i18n.ts';
	import type { LogEntry } from '#lib/shared.ts';
	import Badge from './Badge.svelte';
	import Points from './Points.svelte';
	/** Who was which god in the age that has just ended. */
	let { of }: { of: LogEntry } = $props();
	const lobby = getLobby();
	type Row = { seat: string; god: number; marks: number; power?: number; say?: number };
	const list = $derived((of.data.list as Row[]).toSorted((a, b) => b.marks - a.marks));
</script>

<ul class="space-y-1.5">
	{#each list as x, i (x.seat)}
		<li class="rise well flex items-center gap-3 p-2.5" style:--i={i * 1.5 + 1}>
			<Badge seat={lobby.s.seats[x.seat]} size={28} />
			<span class="min-w-0 flex-1">
				<strong class="block font-serif text-lg leading-tight">{godTitle(of.age, x.god)}</strong>
				<span class="hint">{lobby.s.seats[x.seat]?.name} · {t('marks_n', { n: x.marks })}</span>
			</span>
			<strong class="text-lg whitespace-nowrap">
				{#if x.say}{t('sentence_n', { n: x.say })}{:else}<Points n="+{x.power}" />{/if}
			</strong>
		</li>
	{/each}
</ul>
