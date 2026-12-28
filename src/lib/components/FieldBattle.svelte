<script lang="ts">
	import { untrack } from 'svelte';
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { modName } from '#lib/content/chronicle.ts';
	import { hexLine, signed } from '#lib/content/hex.ts';
	import { groundWords, guessWords, unitName } from '#lib/content/war.ts';
	import {
		advise,
		choices,
		clean,
		estimate,
		heroOrders,
		needsTarget,
		outlook,
		present,
		strength,
		targets,
		type HeroOrder,
		type Orders,
		type OrderType,
		type Side,
		type Unit
	} from '#lib/engine/field.ts';
	import { ground, seeded } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Badge from './Badge.svelte';
	import FieldReport from './FieldReport.svelte';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import Term from './Term.svelte';

	/** A battle in which both sides give their orders in secret. */
	let { id, onclose }: { id: string; onclose: () => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const b = $derived(s.battles[id]);
	const f = $derived(b.field!);
	const g = $derived(ground(s, b));
	const side = $derived<Side | null>(lobby.me === b.att ? 'a' : lobby.me === b.def ? 'd' : null);
	const names = $derived(Object.fromEntries([...b.a, ...b.d].map((x) => [x, s.armies[x]?.name ?? '?'])));
	const last = $derived(lobby.log.findLast((e) => e.type === 'field' && e.data.battle === id));
	const own = $derived(f.units.filter((u) => u.side === side && present(u)));
	const given = $derived(!!side && f.given[side] > 0);
	const other = $derived<Side>(side === 'a' ? 'd' : 'a');
	const seat = (x: Side) => s.seats[x === 'a' ? b.att : b.def];
	const seed = $derived(f.round * 7919 + Number(id.slice(1)));

	let orders = $state<Orders>({});
	let changed = $state(false);
	const key = $derived(`${id}:${f.round}`);
	$effect(() => {
		void key;
		// A new round starts with the orders the server already has, or with a recommendation.
		untrack(() => {
			if (!side) return;
			const kept = lobby.own?.orders?.[id];
			orders = given && kept ? { ...kept } : advise(f, g, side, seeded(seed), 24);
			changed = false;
		});
	});
	const ready = $derived(side ? clean(f, g, side, $state.snapshot(orders)) : {});
	/** What each order would probably bring, if everything else stays as it is. */
	const guesses = $derived.by(() => {
		const out: Record<string, Partial<Record<OrderType, ReturnType<typeof estimate>>>> = {};
		if (!side) return out;
		for (const u of own) {
			out[u.id] = {};
			for (const o of choices(f, g, u)) {
				const now = ready[u.id];
				const at = needsTarget(o) ? (now?.do === o ? now.at : aim(u, o, now?.at)) : undefined;
				const order = { ...now, do: o, at };
				out[u.id][o] = estimate(f, g, side, { ...ready, [u.id]: order }, u.id, seeded(seed), 120);
			}
		}
		return out;
	});
	const chance = $derived(Math.round(outlook(f, g, seeded(seed), 200) * 100));

	/** The target so far if it still fits, otherwise the first one possible. */
	function aim(u: Unit, o: OrderType, at?: string): string | undefined {
		const list = targets(f, u, o);
		return (list.find((x) => x.id === at) ?? list[0])?.id;
	}
	function set(u: Unit, o: OrderType) {
		const { hero, foe, at } = ready[u.id] ?? {};
		orders[u.id] = {
			do: o,
			...(needsTarget(o) ? { at: aim(u, o, at) } : {}),
			...(hero ? { hero, foe } : {})
		};
		changed = true;
	}
	function setHero(u: Unit, h: HeroOrder) {
		const { hero: _h, foe: _f, ...rest } = ready[u.id];
		const list = foes(h);
		orders[u.id] = h === 'lead' || !list.length ? rest : { ...rest, hero: h, foe: list[0].id };
		changed = true;
	}
	const foes = (h: HeroOrder) => f.units.filter((x) => x.side === other && present(x) && (h === 'strike' || x.hero));
	async function send() {
		if ((await lobby.run({ do: 'orders', battle: id, orders: ready })).ok) changed = false;
	}

	let note = $state('');
	let value = $state(1);
	let where = $state<Side>('a');
	async function add() {
		if ((await lobby.run({ do: 'bonus', battle: id, add: { side: where, value, note } })).ok) note = '';
	}
	const part = $derived(!!side || lobby.me === s.gm);
	const icon: Record<OrderType, string> = {
		charge: 'charge',
		hold: 'hold',
		shoot: 'shoot',
		flank: 'flank',
		guard: 'guard',
		rally: 'flag',
		withdraw: 'back'
	};
</script>

{#snippet troop(u: Unit)}
	<li class="py-1" class:opacity-55={!present(u)}>
		<span class="flex items-baseline justify-between gap-2">
			<span>
				{unitName(f, u, names)}
				{#if u.hero}<span class="chip !py-0">
						<Icon name="avatar" size={13} />{s.avatars[u.hero]?.name}
					</span>{/if}
				{#if u.state !== 'ready'}<span class="hint">
						{t(u.state === 'out' ? `rep_end_${u.how}` : `rep_end_${u.state}`)}
					</span>{/if}
			</span>
			<span class="tabular-nums">{present(u) ? u.n : 0}<span class="hint">&nbsp;/ {u.full}</span></span>
		</span>
		<span class="meter" aria-hidden="true">
			<span style:width="{present(u) ? (u.n / u.full) * 100 : 0}%"></span>
		</span>
	</li>
{/snippet}
{#snippet half(x: Side)}
	<section class="well flex-1 p-3">
		<header class="mb-1 flex items-center gap-2">
			<Badge seat={seat(x)} />
			<div class="min-w-0 flex-1">
				<p class="hint">{t(x === 'a' ? 'attacker' : 'defender')} · {seat(x)?.name}</p>
				<h3 class="truncate">
					{b[x].map((m) => names[m]).join(', ')}
				</h3>
			</div>
			<strong class="text-2xl tabular-nums" title={t('field_strength')}>{strength(f, x)}</strong>
		</header>
		<ul>
			{#each f.units.filter((u) => u.side === x) as u (u.id)}{@render troop(u)}{/each}
		</ul>
		<p class="hint mt-1 flex items-center gap-1.5">
			<Icon name={f.given[x] ? 'check' : 'clock'} size={14} />
			{t(f.quick[x] ? 'field_quick_on' : f.given[x] > 0 ? 'field_given' : f.given[x] ? 'field_nobody' : 'field_open')}
		</p>
	</section>
{/snippet}

<Modal patient title={t('battle')} wide {onclose}>
	<p class="hint">{hexLine(s, b.hex)}</p>
	<p class="mb-3">
		<strong>{t('field_of', { round: f.round, max: f.max })}</strong>
		· {t('field_first', { name: seat(f.first)?.name ?? '' })}
		· <Term id="orders" />
	</p>
	{#if last}<FieldReport {f} rounds={last.data.rounds} from={last.data.from} names={last.data.names} />{/if}
	<div class="flex flex-col gap-3 sm:flex-row">{@render half('a')}{@render half('d')}</div>
	<p class="mt-3">{t('field_odds', { n: chance, name: names[b.a[0]] })}</p>
	{#each groundWords(g) as line (line)}<p class="hint flex items-start gap-1.5">
			<Icon name="info" size={16} />{line}
		</p>{/each}
	{#if b.mods.length || (f.round === 1 && part)}
		<details class="mt-2">
			<summary>{t('field_reasons', { n: b.mods.filter((m) => m.on).length })}</summary>
			<p class="hint mt-1">{t('field_reasons_note')}</p>
			<ul class="mt-1">
				{#each b.mods as m (m.id)}<li class:opacity-50={!m.on}>
						<label class="flex items-center gap-2 py-0.5">
							<input
								type="checkbox"
								class="accent-accent size-4"
								checked={m.on}
								disabled={!part || f.round > 1}
								onchange={() => lobby.run({ do: 'bonus', battle: id, mod: m.id })}
							/>
							<span class="flex-1" class:line-through={!m.on}>
								{t(m.side === 'a' ? 'attacker' : 'defender')}: {modName(m)}
							</span>
							<span class="tabular-nums">{signed(m.value)}</span>
						</label>
					</li>{/each}
			</ul>
			{#if part && f.round === 1}
				<form class="mt-2 flex flex-wrap items-end gap-2" onsubmit={(e) => (e.preventDefault(), add())}>
					<label class="min-w-48 flex-1">
						<span class="label">{t('bonus_add')}</span>
						<input class="field" bind:value={note} maxlength="80" placeholder={t('bonus_eg')} />
					</label>
					<select class="field !w-auto" bind:value={where} aria-label={t('bonus_side')}>
						<option value="a">{t('attacker')}</option><option value="d">{t('defender')}</option>
					</select>
					<select class="field !w-auto" bind:value aria-label={t('bonus_value')}>
						{#each [2, 1, -1, -2] as n (n)}<option value={n}>{signed(n)}</option>{/each}
					</select>
					<button class="btn" disabled={!note.trim()}>{t('add')}</button>
				</form>
			{/if}
		</details>
	{/if}

	{#if side}
		<section class="mt-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h3>{t('field_orders')}</h3>
				<button
					type="button"
					class="btn small"
					onclick={() => ((orders = advise(f, g, side, Math.random, 60)), (changed = true))}
				>
					<Icon name="info" size={16} />{t('field_advise')}
				</button>
			</div>
			<p class="hint">{t('field_secret', { name: seat(other)?.name ?? '' })}</p>
			<ul class="mt-2 space-y-3">
				{#each own as u, i (u.id)}
					{@const now = ready[u.id]}
					{@const guess = guesses[u.id]?.[now.do]}
					<li class="card rise p-3" style:--i={i}>
						<div role="group" aria-label={unitName(f, u, names)}>
							<p class="mb-2"><strong>{unitName(f, u, names)}</strong> <span class="hint">({u.n})</span></p>
							<div class="flex flex-wrap gap-1.5">
								{#each choices(f, g, u) as o (o)}
									{@const x = guesses[u.id]?.[o]}
									<button type="button" class="btn small order" aria-pressed={now.do === o} onclick={() => set(u, o)}>
										<span class="flex items-center gap-1.5"><Icon name={icon[o]} size={16} />{t(`do_${o}`)}</span>
										{#if x}<span class="guess" aria-hidden="true">
												<span class="bg-good" style:width="{Math.min(100, (x.hits / 6) * 100)}%"></span>
												<span class="bg-bad" style:width="{Math.min(100, x.lost * 200)}%"></span>
											</span>{/if}
									</button>
								{/each}
							</div>
							{#if needsTarget(now.do) && targets(f, u, now.do).length > 1}
								<div class="mt-2 flex flex-wrap items-center gap-1.5">
									<span class="hint">{t('field_at')}</span>
									{#each targets(f, u, now.do) as x (x.id)}<button
											type="button"
											class="btn small"
											aria-pressed={now.at === x.id}
											onclick={() => ((orders[u.id] = { ...now, at: x.id }), (changed = true))}
										>
											{unitName(f, x, names)}
										</button>{/each}
								</div>
							{/if}
							<p class="hint mt-2">{t(`do_${now.do}_s`)}</p>
							{#if guess}<p class="mt-1">{guessWords(guess)}</p>{/if}
							{#if u.hero && u.state !== 'scattered'}
								<div class="border-line mt-2 border-t pt-2">
									<div class="flex flex-wrap items-center gap-1.5">
										<span class="flex items-center gap-1.5">
											<Icon name="avatar" size={16} /><strong>{s.avatars[u.hero]?.name}</strong>
										</span>
										{#each heroOrders.filter((h) => h === 'lead' || foes(h).length) as h (h)}<button
												type="button"
												class="btn small"
												aria-pressed={(now.hero ?? 'lead') === h}
												onclick={() => setHero(u, h)}
											>
												{t(`hero_${h}`)}
											</button>{/each}
									</div>
									{#if now.hero && foes(now.hero).length > 1}
										<div class="mt-2 flex flex-wrap items-center gap-1.5">
											<span class="hint">{t('field_at')}</span>
											{#each foes(now.hero) as x (x.id)}<button
													type="button"
													class="btn small"
													aria-pressed={now.foe === x.id}
													onclick={() => ((orders[u.id] = { ...now, foe: x.id }), (changed = true))}
												>
													{now.hero === 'duel' ? s.avatars[x.hero!]?.name : unitName(f, x, names)}
												</button>{/each}
										</div>
									{/if}
									<p class="hint mt-1">{t(`hero_${now.hero ?? 'lead'}_s`)}</p>
								</div>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
			<p class="hint mt-2">{t('field_bars')}</p>
		</section>
	{/if}
	{#snippet footer()}
		{#if lobby.isLead && !f.given[other] && (given || !side)}
			<button
				type="button"
				class="btn"
				title={t('field_force_s')}
				onclick={() => lobby.run({ do: 'orders', battle: id, force: true })}
			>
				{t('field_force')}
			</button>
		{/if}
		{#if side}
			<button
				type="button"
				class="btn"
				aria-pressed={f.quick[side]}
				title={t('field_quick_s')}
				onclick={() => lobby.run({ do: 'finish', battle: id, on: !f.quick[side] })}
			>
				{t('field_quick')}
			</button>
			<button type="button" class="btn main" disabled={given && !changed} onclick={send}>
				<Icon name={given && !changed ? 'clock' : 'swords'} />
				{given && !changed
					? t('field_waiting', { name: seat(other)?.name ?? '' })
					: t(given ? 'field_change' : 'field_send')}
			</button>
		{/if}
	{/snippet}
</Modal>

<style>
	.meter,
	.guess span {
		display: block;
		height: 4px;
		border-radius: 2px;
	}
	.meter {
		background: var(--line);
		overflow: hidden;
	}
	.meter span {
		display: block;
		height: 100%;
		background: var(--accent);
		transition: width 0.5s var(--ease);
	}
	.order {
		flex-direction: column;
		align-items: stretch;
		gap: 4px;
	}
	.guess {
		display: grid;
		gap: 2px;
		width: 100%;
	}
	.guess span {
		height: 3px;
		min-width: 2px;
	}
</style>
