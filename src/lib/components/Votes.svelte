<script lang="ts">
	import { pop, settle, unfold } from '#lib/client/motion.ts';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { subject } from '#lib/content/chronicle.ts';
	import type { Vote } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';

	/** Open votes with the choice of everyone. Votes on battle bonuses appear in the battle itself. */
	let { filter = () => true, title = true }: { filter?: (v: Vote) => boolean; title?: boolean } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const list = $derived(Object.values(s.votes).filter((v) => v.subject.k !== 'bonus' && filter(v)));
</script>

{#if list.length}
	<section aria-label={t('votes')}>
		{#if title}<h3 class="mb-2 flex items-center gap-2"><Icon name="vote" />{t('votes')}</h3>{/if}
		<ul class="space-y-2">
			{#each list as v (v.id)}
				{@const my = lobby.me ? v.ballots[lobby.me] : undefined}
				<li class="well p-2.5" in:pop out:unfold animate:settle>
					<p>{subject(v.subject, s)}</p>
					<p class="hint">
						{v.by ? t('vote_by', { name: s.seats[v.by]?.name ?? '?' }) : t('vote_app')}{v.unanimous
							? ` · ${t('vote_unanimous')}`
							: ''}
					</p>
					<div class="mt-1.5 flex flex-wrap items-center gap-2">
						{#if lobby.me && v.eligible.includes(lobby.me)}
							<button
								type="button"
								class="btn small"
								aria-pressed={my === true}
								onclick={() => lobby.run({ do: 'vote', vote: v.id, yes: true })}
							>
								<Icon name="check" size={16} />{t('yes')}
							</button>
							<button
								type="button"
								class="btn small"
								aria-pressed={my === false}
								onclick={() => lobby.run({ do: 'vote', vote: v.id, yes: false })}
							>
								<Icon name="close" size={16} />{t('no')}
							</button>
						{/if}
						<span class="flex items-center gap-1">
							{#each v.eligible as id (id)}
								<span
									class="relative"
									class:opacity-35={v.ballots[id] === undefined}
									title="{s.seats[id]?.name}: {t(
										v.ballots[id] === undefined ? 'vote_open' : v.ballots[id] ? 'yes' : 'no'
									)}"
								>
									<Badge seat={s.seats[id]} size={22} />
									{#if v.ballots[id] !== undefined}<span
											class="bg-panel absolute -right-1 -bottom-1 rounded-full {v.ballots[id]
												? 'text-good'
												: 'text-bad'}"
										>
											<Icon name={v.ballots[id] ? 'check' : 'close'} size={11} />
										</span>{/if}
								</span>
							{/each}
						</span>
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}
