<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { getTool } from '#lib/client/tool.svelte.ts';
	import { alive, TABLE, type Thingy } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	/** Small details that tell the gods what an action was about. Only asked for when a god of the age cares. */
	const lobby = getLobby();
	const tool = getTool();
	const s = $derived(lobby.s);
	const a = $derived(tool.a);
	const key = $derived(tool.key);
	const age = $derived(s.gods?.age ?? 0);
	const subjects = $derived(age === 1 ? ['art', 'custom', 'festival'] : ['realm']);
	const people = $derived(
		((key === 'commandRace' || (key === 'commandCity' && age === 1)) && a.task === 'other') ||
			(key === 'event' && a.task === 'other' && /^(race|city):/.test(tool.target))
	);
	const me = $derived(lobby.me);
	const kinds: Thingy[] = ['race', 'city', 'order', 'avatar', 'artifact', 'army'];
	const others = $derived([
		...kinds.map((k) => ({
			t: k as string,
			label: t(`things_${k}`),
			list: alive(s[TABLE[k]] as Record<string, any>).filter((x) => !(x.creators ?? [x.by]).includes(me))
		})),
		{
			t: 'place',
			label: t('refers_place'),
			list: Object.values(s.map?.places ?? {}).filter((x) => x.by && x.by !== me)
		}
	]);
	const legend = $derived(age === 1 && !!a.story?.trim() && others.some((x) => x.list.length));
	$effect(() => {
		if (!people && a.subject) a.subject = '';
		if (!legend && a.refers) a.refers = '';
	});
</script>

{#if key === 'advance' && age > 0}
	<label class="block">
		<span class="label">{t('field_what')}</span>
		<select class="field" bind:value={a.field}>
			{#each ['', 'craft', 'lore'] as x (x)}<option value={x}>{t(`field_${x || 'none'}`)}</option>{/each}
		</select>
	</label>
{/if}
{#if people && age > 0}
	<label class="block">
		<span class="label">{t('subject_what')}</span>
		<select class="field" bind:value={a.subject}>
			{#each ['', ...subjects] as x (x)}<option value={x}>{t(`subject_${x || 'none'}`)}</option>{/each}
		</select>
	</label>
{/if}
{#if legend}
	<label class="block">
		<span class="label">{t('refers_what')}</span>
		<select class="field" bind:value={a.refers}>
			<option value="">{t('refers_none')}</option>
			{#each others as l (l.t)}{#if l.list.length}<optgroup label={l.label}>
						{#each l.list as x (x.id)}<option value="{l.t}:{x.id}">{x.name}</option>{/each}
					</optgroup>{/if}{/each}
		</select>
	</label>
{/if}
