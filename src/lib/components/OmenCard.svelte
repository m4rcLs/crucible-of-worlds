<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { rise, unfold } from '#lib/client/motion.ts';
	import { MOODS, omenText, placed, unrest } from '#lib/content/omen.ts';
	import { gifts, type Gift } from '#lib/engine/catalog.ts';
	import { elsewhere, find, GIFT, struck, tension, told, whereabouts, type Omen } from '#lib/engine/index.ts';
	import { distance } from '#lib/engine/hex.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import Icon from './Icon.svelte';
	import NameField from './NameField.svelte';
	import Points from './Points.svelte';
	import Term from './Term.svelte';

	/** What the Director has announced, and the three answers a god can give. */
	let {
		omen,
		detour = $bindable([]),
		onclose,
		onplace
	}: { omen: Omen; detour?: number[]; onclose: () => void; onplace: (hex: number) => void } = $props();
	const WAYS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
	const lobby = getLobby();
	const id = $props.id();
	const s = $derived(lobby.s);
	const mood = $derived(MOODS[omen.mood]);
	const mine = $derived(!!lobby.me && struck(s, omen).seats.includes(lobby.me));
	const power = $derived(lobby.seat?.power ?? 0);
	const can = $derived(!!lobby.seat?.inGame && s.stage === 'turns');
	const have = $derived(told(omen));
	const rest = $derived(omen.prevent - have);
	const places = $derived(can ? elsewhere(s) : []);
	/** The people an order could belong to. */
	const folk = $derived(
		(omen.ref?.t === 'race' ? omen.ref.id : omen.ref && find(s, omen.ref)?.race) || s.map!.owner[omen.hex]
	);
	const open = $derived(gifts.filter((x) => x === 'avatar' || !!folk));

	let how = $state<'prevent' | 'redirect' | 'use' | ''>('');
	let amount = $state(1);
	let to = $state(0);
	let gift = $state<Gift>('avatar');
	let name = $state('');
	let strength = $state('');
	let weakness = $state('');
	const title = $derived(omenText(omen, 't'));
	const answers = $derived([
		{ k: 'prevent', n: rest, off: false },
		{ k: 'redirect', n: omen.redirect, off: !!omen.moved || !places.length },
		{ k: 'use', n: Math.min(...open.map((x) => GIFT[x])), off: !!omen.use }
	] as const);
	function choose(k: typeof how) {
		how = how === k ? '' : k;
		amount = Math.max(1, Math.min(rest, power));
		to = 0;
		if (k !== 'use') return;
		gift = open.includes(gift) ? gift : open[0];
		// The names belong to the world, so they are in its language.
		const about = { title: omenText(omen, 't', s.lang) };
		strength ||= t('omen_strong', about, s.lang).slice(0, 60);
		weakness ||= t('omen_weak', about, s.lang).slice(0, 60);
	}
	const spot = $derived(how === 'redirect' ? places[to] : undefined);
	$effect(() => {
		detour = spot?.hexes ?? [];
	});
	/** Another place, in words: the thing it would strike, or what lies there. */
	const label = (x: (typeof places)[number]) => {
		const name = [x.ref, x.other].flatMap((r) => (r ? (find(s, r)?.name ?? []) : [])).join(' – ');
		if (name) return name;
		const m = s.map!;
		const [a, b] = [omen.hex, x.hex].map((h) => ({
			x: (h % m.w) + (Math.floor(h / m.w) & 1) / 2,
			y: Math.floor(h / m.w) * 0.87
		}));
		// Eight directions, beginning in the east and turning towards the south, as on the screen.
		const way = Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 4) / Math.PI + 8) % 8;
		const far = t(`omen_way_${WAYS[way]}`, { n: distance(m, omen.hex, x.hex) });
		const place = whereabouts(s, x.hex);
		return place.name ? `${far}, ${placed(place)}` : far;
	};
	const price = $derived(how === 'use' ? GIFT[gift] : how === 'redirect' ? omen.redirect : Math.min(amount || 0, rest));
	async function answer() {
		const base = { do: 'omen', id: omen.id, how };
		const more =
			how === 'prevent'
				? { amount }
				: how === 'redirect'
					? { hex: spot?.hex, ref: spot?.ref?.id }
					: { gift, name, strength, weakness };
		if ((await lobby.run({ ...base, ...more })).ok) how = '';
	}
</script>

<section
	class="card high absolute top-3 left-3 z-20 max-h-[calc(100%-1.5rem)] w-[min(25rem,calc(100%-1.5rem))] scroll-y p-4"
	aria-label="{t('omen')}: {title}"
	transition:rise={{ y: -18, duration: 300 }}
>
	<header class="mb-1 flex items-start gap-2.5">
		<span class="mt-1 {omen.mood < 0 ? 'text-bad' : omen.mood > 0 ? 'text-good' : 'text-accent'}">
			<Icon name="omen" size={24} />
		</span>
		<div class="min-w-0 flex-1">
			<h2>{title}</h2>
			<p class="hint">
				<Term id="omen" /> · {t(`omen_${mood}`)} · {t(`teller_${s.settings.turns.director ?? 'off'}`)}
			</p>
		</div>
		<button type="button" class="btn icon small ghost" aria-label={t('close')} onclick={onclose}>
			<Icon name="close" size={16} />
		</button>
	</header>
	<p class="font-serif text-lg leading-snug">{omenText(omen, 'a')}</p>
	<p class="mt-2">{omenText(omen, 'e')}</p>
	<p class="hint mt-1">
		{t('omen_when')}
		{#if mine}<strong class="text-text">{t('omen_struck')}</strong>{/if}
		<button type="button" class="hover:text-text underline" onclick={() => onplace(omen.hex)}>{t('show_place')}</button>
	</p>
	<p class="hint">{t('omen_tension')}: {t(`tension_${unrest(tension(s))}`)}</p>
	{#if omen.moved}<p class="mt-2 text-sm">{t('omen_moved', { name: s.seats[omen.moved]?.name ?? '' })}</p>{/if}
	{#if omen.use}<p class="mt-2 text-sm">
			{t('omen_used', { name: s.seats[omen.use.seat]?.name ?? '', what: omen.use.action.name })}
		</p>{/if}
	{#if have}
		<div class="mt-2 flex items-center gap-2 text-sm">
			<Points>{t('omen_progress', { have, need: omen.prevent })}</Points>
			<span class="flex gap-1">
				{#each Object.keys(omen.paid) as p (p)}<Badge seat={s.seats[p]} size={18} />{/each}
			</span>
		</div>
	{/if}

	{#if can}
		<h3 class="mt-3 mb-1.5">{t('omen_answers')}</h3>
		<div class="grid grid-cols-3 gap-1.5">
			{#each answers as x (x.k)}
				<button
					type="button"
					class="btn !h-auto flex-col !gap-0.5 !px-1 py-2"
					aria-pressed={how === x.k}
					aria-expanded={how === x.k}
					disabled={x.off}
					onclick={() => choose(x.k)}
				>
					<span>{t(`omen_${x.k}`)}</span><span class="text-sm"><Points n={x.n} /></span>
				</button>
			{/each}
		</div>
		{#if how}
			<form
				class="well mt-2 space-y-3 p-3"
				transition:unfold
				onsubmit={(e) => {
					e.preventDefault();
					void answer();
				}}
			>
				<p class="text-sm">{t(`omen_${how}_s`)}</p>
				{#if how === 'prevent'}
					<div>
						<label class="label" for="{id}n">{t('omen_amount')}</label>
						<input
							id="{id}n"
							type="number"
							class="field !w-24 tabular-nums"
							min="1"
							max={Math.max(1, Math.min(rest, power))}
							bind:value={amount}
							required
						/>
					</div>
				{:else if how === 'redirect'}
					<div>
						<label class="label" for="{id}t">{t('omen_to')}</label>
						<select id="{id}t" class="field" bind:value={to} onchange={() => spot && onplace(spot.hex)}>
							{#each places as x, i (`${x.hex}:${x.ref?.id}:${x.other?.id}`)}<option value={i}>
									{label(x)}
								</option>{/each}
						</select>
					</div>
				{:else}
					<div>
						<label class="label" for="{id}g">{t('omen_gift')}</label>
						<select id="{id}g" class="field" bind:value={gift}>
							{#each open as x (x)}<option value={x}>{t(`gift_${x}`)} ({GIFT[x]})</option>{/each}
						</select>
					</div>
					{#key gift}<NameField
							bind:value={name}
							kind={gift === 'avatar' ? 'person' : gift}
							race={folk}
							label={t('name')}
						/>{/key}
					{#if gift === 'avatar' && s.settings.rules.avatars}
						<div>
							<label class="label" for="{id}s">{t('omen_strength')}</label>
							<input id="{id}s" class="field" bind:value={strength} maxlength="60" required />
						</div>
						<div>
							<label class="label" for="{id}w">{t('omen_weakness')}</label>
							<input id="{id}w" class="field" bind:value={weakness} maxlength="60" required />
						</div>
					{/if}
				{/if}
				<div class="flex gap-2">
					<button
						class="btn main small"
						disabled={lobby.busy || price > power || price < 1 || (how === 'use' && !name.trim())}
					>
						<Icon name="check" size={16} />{t(`omen_${how}`)} · <Points n={price} />
					</button>
					<button type="button" class="btn small" onclick={() => (how = '')}>{t('cancel')}</button>
				</div>
			</form>
		{/if}
		<p class="hint mt-2">{t('omen_wait')}</p>
	{/if}
</section>
