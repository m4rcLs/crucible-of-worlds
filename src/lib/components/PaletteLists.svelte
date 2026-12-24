<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	let { edit = false }: { edit?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
</script>

<div class="grid gap-4 sm:grid-cols-2">
	{#each ['yes', 'no'] as const as l (l)}
		<section class="border-line rounded-xl border p-3">
			<h3 class="flex items-center gap-2 {l === 'yes' ? 'text-good' : 'text-bad'}">
				<Icon name={l === 'yes' ? 'check' : 'close'} />{t(`palette_${l}`)}
			</h3>
			<ul class="mt-2 space-y-1.5">
				{#each s.palette.entries.filter((e) => e.list === l) as e (e.id)}
					<li class="flex items-start gap-2">
						<span class="mt-0.5"><Badge seat={s.seats[e.by]} size={18} /></span>
						<span class="min-w-0 flex-1 break-words">{e.text}</span>
						{#if edit && lobby.me}
							<button
								type="button"
								class="opacity-60 hover:opacity-100"
								aria-label={t('palette_remove', { text: e.text })}
								title={t('palette_remove', { text: e.text })}
								onclick={() => lobby.run({ do: 'propose', subject: { k: 'paletteRemove', id: e.id, text: e.text } })}
							>
								<Icon name="trash" size={16} />
							</button>
						{/if}
					</li>
				{:else}<li class="hint">{t('palette_empty')}</li>{/each}
			</ul>
		</section>
	{/each}
</div>
