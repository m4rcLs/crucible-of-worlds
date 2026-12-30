<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { directors, harshness } from '#lib/engine/catalog.ts';
	import { MAX_NPCS, MAX_PLAYERS, npcs } from '#lib/engine/index.ts';
	import { houseRules, LIMITS, optionalRules } from '#lib/engine/settings.ts';
	import { sizeFor, SIZES } from '#lib/engine/hex.ts';
	import { locale, t } from '#lib/i18n.ts';
	import { download, readJson } from '#lib/client/files.ts';
	import { styleOf } from '#lib/names/index.ts';
	import Icon from './Icon.svelte';
	import LookPicker from './LookPicker.svelte';
	import Badge from './Badge.svelte';
	import Modal from './Modal.svelte';
	import NpcForm from './NpcForm.svelte';
	import SetupBefore from './SetupBefore.svelte';
	import SettingsEditor from './SettingsEditor.svelte';
	import Share from './Share.svelte';
	import StylePicker from './StylePicker.svelte';

	const lobby = getLobby();
	const s = $derived(lobby.s);
	const set = $derived(s.settings);
	const off = $derived(!lobby.isLead);
	const others = $derived(lobby.members.filter((p) => p.id !== lobby.me).map((p) => p.color));
	const rivals = $derived(npcs(s));
	const size = $derived(
		set.map.auto
			? 'auto'
			: (Object.entries(SIZES).find(([, x]) => x.w === set.map.w && x.h === set.map.h)?.[0] ?? 'own')
	);
	/** A game master needs no room on the map. */
	const count = $derived(lobby.members.filter((p) => p.id !== s.gm).length);
	const fit = $derived(sizeFor(count));
	const extras = [...optionalRules, 'citySize', 'avatars'] as const;
	const preset = $derived(
		[...extras, ...houseRules].every((k) => !set.rules[k])
			? 'rulebook'
			: extras.every((k) => set.rules[k])
				? 'extended'
				: 'own'
	);
	const save = (...values: [string, unknown][]) => lobby.run({ do: 'setting', values });
	let name = $state(lobby.seat?.name ?? '');
	let color = $state(lobby.seat?.color ?? '');
	let symbol = $state(lobby.seat?.symbol ?? '');
	let edit = $state(false);
	let adding = $state(false);
	let advanced = $state(false);
	let style = $state(false);
	let file = $state<HTMLInputElement>();

	async function profile() {
		if ((await lobby.run({ do: 'profile', name, color, symbol })).ok) edit = false;
	}
	async function load() {
		const x = await readJson(file);
		if (!x?.settings) return toast(t('x_file'), true);
		if ((await lobby.run({ do: 'settings', settings: x.settings })).ok) toast(t('settings_loaded'));
	}
</script>

<div class="space-y-7">
	<Share part="invite" />

	<section>
		<h3 class="mb-2">{t('your_profile')}</h3>
		{#if edit}
			<label class="label" for="pn">{t('your_name')}</label>
			<input id="pn" class="field" bind:value={name} maxlength="30" />
			<LookPicker bind:color bind:symbol taken={others} />
			<button type="button" class="btn main mt-3" onclick={profile}>{t('save')}</button>
		{:else}
			<button type="button" class="btn small" onclick={() => (edit = true)}>
				<Icon name="pen" size={16} />{t('profile_edit')}
			</button>
		{/if}
	</section>

	<section>
		<h3 class="mb-1">{t('gm')}</h3>
		<p class="hint mb-2">{t('gm_note')}</p>
		<select
			class="field"
			disabled={!lobby.isHost}
			value={s.gm ?? ''}
			aria-label={t('gm')}
			onchange={(e) => lobby.run({ do: 'gm', seat: e.currentTarget.value || null })}
		>
			<option value="">{t('gm_none')}</option>
			{#each lobby.people as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
		</select>
	</section>

	<section>
		<h3 class="mb-1">{t('npcs')}</h3>
		<p class="hint mb-2">{t('npc_note')}</p>
		{#if rivals.length}
			<ul class="mb-3 space-y-2">
				{#each rivals as p (p.id)}
					<li class="well flex items-center gap-2 p-2.5">
						<Badge seat={p} />
						<span class="min-w-0 flex-1">
							<strong>{p.name}</strong> · {t(`temper_${p.npc?.temper}`)}
							<span class="hint block">{t(`temper_${p.npc?.temper}_s`)}</span>
						</span>
						{#if lobby.isHost}<button
								type="button"
								class="btn small icon"
								aria-label="{t('remove')}: {p.name}"
								title={t('remove')}
								onclick={() => lobby.run({ do: 'kick', seat: p.id })}
							>
								<Icon name="close" size={16} />
							</button>{/if}
					</li>
				{/each}
			</ul>
			<label class="label" for="harsh">{t('set_turns_npc')}</label>
			<select
				id="harsh"
				class="field"
				disabled={off}
				value={set.turns.npc ?? 'normal'}
				onchange={(e) => save(['turns.npc', e.currentTarget.value])}
			>
				{#each harshness as x (x)}<option value={x}>{t(`harsh_${x}`)}</option>{/each}
			</select>
			<p class="hint mt-1 mb-3">{t(`harsh_${set.turns.npc ?? 'normal'}_s`)}</p>
		{:else if off}<p class="hint">{t('npc_none')}</p>{/if}
		{#if off}{:else if rivals.length >= MAX_NPCS || lobby.members.length >= MAX_PLAYERS}
			<p class="hint">{t('npc_most', { max: MAX_NPCS })}</p>
		{:else if adding}<NpcForm ondone={() => (adding = false)} />
		{:else}<button type="button" class="btn small" onclick={() => (adding = true)}>
				<Icon name="plus" size={16} />{t('npc_add')}
			</button>{/if}
	</section>

	<section>
		<h3 class="mb-1">{t('director')}</h3>
		<p class="hint mb-2">{t('director_note')}</p>
		<select
			class="field"
			disabled={off}
			value={set.turns.director ?? 'off'}
			aria-label={t('director')}
			aria-describedby="teller"
			onchange={(e) => save(['turns.director', e.currentTarget.value])}
		>
			{#each directors as x (x)}<option value={x}>{t(`teller_${x}`)}</option>{/each}
		</select>
		<p class="hint mt-1" id="teller">{t(`teller_${set.turns.director ?? 'off'}_s`)}</p>
	</section>

	<SetupBefore />

	<section>
		<h3 class="mb-2">{t('map_size')}</h3>
		<div class="flex flex-wrap gap-2">
			<button
				type="button"
				class="btn"
				disabled={off}
				aria-pressed={size === 'auto'}
				onclick={() => save(['map.auto', true], ['map.area', 3])}
			>
				{t('size_map_auto')} <span class="hint">{fit.w} × {fit.h}</span>
			</button>
			{#each Object.entries(SIZES) as [k, x] (k)}
				<button
					type="button"
					class="btn"
					disabled={off}
					aria-pressed={size === k}
					onclick={() => save(['map.w', x.w], ['map.h', x.h], ['map.area', x.area])}
				>
					{t(`size_map_${k}`)} <span class="hint">{x.w} × {x.h}</span>
				</button>
			{/each}
		</div>
		<p class="hint mt-1.5">{size === 'auto' ? t('map_size_auto', { n: count }) : t('map_size_own')}</p>
		<div class="mt-2 flex flex-wrap items-end gap-3">
			{#each ['w', 'h'] as const as k (k)}
				{@const [min, max] = LIMITS[`map.${k}`]}
				<label class="block">
					<span class="label">{t(`map_${k}`)} <span class="hint font-normal">{min}–{max}</span></span>
					<input
						type="number"
						class="field !w-28"
						{min}
						{max}
						disabled={off}
						value={set.map[k]}
						onchange={(e) => {
							const n = Math.min(max, Math.max(min, Math.round(Number(e.currentTarget.value)) || set.map[k]));
							e.currentTarget.value = String(n);
							save([`map.${k}`, n]);
						}}
					/>
				</label>
			{/each}
		</div>
		<p class="hint mt-1">{t('map_size_note', { n: set.map.area })}</p>
	</section>

	<section>
		<h3 class="mb-1">{t('rules')}</h3>
		<div class="flex flex-wrap gap-2">
			{#each ['rulebook', 'extended'] as const as p (p)}
				<button
					type="button"
					class="btn"
					disabled={off}
					aria-pressed={preset === p}
					onclick={() =>
						save(
							...[...extras, ...(p === 'rulebook' ? houseRules : [])].map((k): [string, unknown] => [
								`rules.${k}`,
								p === 'extended'
							])
						)}
				>
					{t(`rules_${p}`)}
				</button>
			{/each}
		</div>
		<p class="hint mt-1">{t(`rules_${preset}_note`)}</p>
		<ul class="mt-3 space-y-2">
			{#each ['citySize', 'avatars', ...houseRules] as const as k (k)}
				<li>
					<label class="flex items-start gap-2.5">
						<input
							type="checkbox"
							class="accent-accent mt-1 size-5 shrink-0"
							disabled={off}
							checked={set.rules[k]}
							onchange={(e) => save([`rules.${k}`, e.currentTarget.checked])}
						/>
						<span>{t(`rule_${k}`)}<span class="hint block">{t(`rule_${k}_s`)}</span></span>
					</label>
				</li>
			{/each}
		</ul>
		<details class="mt-2">
			<summary>{t('settings_rules')}</summary>
			<ul class="mt-2 space-y-2">
				{#each optionalRules as k (k)}
					<li>
						<label class="flex items-start gap-2.5">
							<input
								type="checkbox"
								class="accent-accent mt-1 size-5 shrink-0"
								disabled={off}
								checked={set.rules[k]}
								onchange={(e) => save([`rules.${k}`, e.currentTarget.checked])}
							/>
							<span>{t(`rule_${k}`)}<span class="hint block">{t(`rule_${k}_s`)}</span></span>
						</label>
					</li>
				{/each}
			</ul>
		</details>
	</section>

	<section>
		<h3 class="mb-1">{t('names')}</h3>
		<p>
			{t('names_world')}: <strong>{styleOf(set.names.style)?.name[locale()] ?? t('style_mixed')}</strong>
			<button type="button" class="btn small ml-1" disabled={off} onclick={() => (style = true)}>{t('change')}</button>
		</p>
		<label class="label mt-3" for="others">{t('names_others')}</label>
		<select
			id="others"
			class="field"
			disabled={off}
			value={set.names.others}
			onchange={(e) => save(['names.others', e.currentTarget.value])}
		>
			<option value="auto">{t('names_others_auto', { now: t(s.gm ? 'off' : 'on') })}</option>
			<option value="on">{t('on')}</option>
			<option value="off">{t('off')}</option>
		</select>
		<p class="hint mt-1">{t('names_others_note')}</p>
	</section>

	<section>
		<h3 class="mb-1">{t('pace')}</h3>
		<label class="mb-3 flex items-start gap-2.5">
			<input
				type="checkbox"
				class="accent-accent mt-1 size-5 shrink-0"
				disabled={off}
				checked={set.turns.together}
				onchange={(e) => save(['turns.together', e.currentTarget.checked])}
			/>
			<span>{t('set_turns_together')}<span class="hint block">{t('together_note')}</span></span>
		</label>
		<label class="label" for="timer">{t('set_turns_timer')}</label>
		<select
			id="timer"
			class="field"
			disabled={off}
			value={set.turns.timer}
			onchange={(e) => save(['turns.timer', Number(e.currentTarget.value)])}
		>
			<option value={0}>{t('timer_none')}</option>
			{#each [...new Set([1, 6, 12, 24, 48, 72, 168, set.turns.timer])]
				.filter(Boolean)
				.sort((a, b) => a - b) as h (h)}<option value={h}>{t('timer_hours', { n: h })}</option>{/each}
		</select>
		<p class="hint mt-1">{t('timer_note')}</p>
	</section>

	<section class="flex flex-wrap gap-2">
		<button type="button" class="btn" onclick={() => (advanced = true)}>
			<Icon name="settings" />{t('settings_all')}
		</button>
		<button
			type="button"
			class="btn"
			onclick={() =>
				download(
					`${s.name} – ${t('rules')}.json`,
					JSON.stringify({ app: 'crucible-of-worlds', settings: set }, null, 2)
				)}
		>
			<Icon name="download" />{t('settings_save')}
		</button>
		{#if !off}
			<button type="button" class="btn" onclick={() => file?.click()}>{t('settings_load')}</button>
			<input bind:this={file} type="file" accept="application/json,.json" class="hidden" onchange={load} />
		{/if}
	</section>
</div>
{#if advanced}<Modal bind:open={advanced} title={t('settings_all')} wide><SettingsEditor readonly={off} /></Modal>{/if}
{#if style}
	<Modal bind:open={style} title={t('names_world')} wide>
		<StylePicker value={set.names.style} onpick={(x) => (save(['names.style', x]), (style = false))} />
	</Modal>
{/if}
