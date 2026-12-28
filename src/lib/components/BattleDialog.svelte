<script lang="ts">
	import { getLobby } from '#lib/client/lobby.svelte.ts';
	import { modName } from '#lib/content/chronicle.ts';
	import { hexLine, signed } from '#lib/content/hex.ts';
	import { carried, eraseCost, sum } from '#lib/engine/index.ts';
	import { t } from '#lib/i18n.ts';
	import Dice from './Dice.svelte';
	import Badge from './Badge.svelte';
	import FieldBattle from './FieldBattle.svelte';
	import FieldReport from './FieldReport.svelte';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import Term from './Term.svelte';
	import Points from './Points.svelte';
	import Say from './Say.svelte';
	import { points } from '#lib/client/points.ts';

	let { id, onclose }: { id: string; onclose: () => void } = $props();
	const lobby = getLobby();
	const s = $derived(lobby.s);
	const b = $derived(s.battles[id]);
	const duel = $derived(b.kind === 'duel');
	const name = (x: string) => (duel ? s.avatars[x]?.name : s.armies[x]?.name) ?? '?';
	const part = $derived(lobby.me === b.att || lobby.me === b.def || lobby.me === s.gm);
	const both = $derived(b.att === b.def);
	const mine = $derived(b.phase === 'choice' && lobby.me === (b.winner === 'a' ? b.att : b.def));
	const agreed = $derived((lobby.me === b.att && b.ok.a) || (lobby.me === b.def && lobby.me !== b.att && b.ok.d));
	let side = $state<'a' | 'd'>('a');
	let value = $state(1);
	let note = $state('');
	let fate = $state('spare');
	let artifact = $state('');
	let city = $state('occupy');
	let destroy = $state<string[]>([]);
	const loser = $derived(duel && b.losers[0] ? s.avatars[b.losers[0]] : undefined);
	const loot = $derived(loser ? carried(s, loser.id) : []);
	const armyPrice = $derived(eraseCost(s, 'army', null).value);
	const cityPrice = $derived(b.city ? eraseCost(s, 'city', s.cities[b.city]).value : 0);
	const price = $derived(destroy.length * armyPrice + (city === 'erase' && b.city && b.winner === 'a' ? cityPrice : 0));
	const report = $derived(b.field && lobby.log.findLast((e) => e.type === 'field' && e.data.battle === id));
	const last = $derived(
		lobby.log.findLast(
			(e) => (e.type === 'clash' || e.type === 'duel') && e.data.hex === b.hex && e.round >= s.round - 1
		)
	);
	/** Chance that the attacker wins, counted over all dice results. */
	const odds = $derived.by(() => {
		if (b.phase !== 'bonuses') return 0;
		const [a, d] = [
			sum(s, b, 'a') + (duel ? s.avatars[b.a[0]].level : 0),
			sum(s, b, 'd') + (duel ? s.avatars[b.d[0]].level : 0)
		];
		let ways: Record<number, number> = { 0: 1 };
		for (let i = 0; i < (duel ? 3 : 2); i++) {
			const next: Record<number, number> = {};
			for (const [n, w] of Object.entries(ways))
				for (let k = 1; k <= 6; k++) next[Number(n) + k] = (next[Number(n) + k] ?? 0) + w;
			ways = next;
		}
		let [win, tie, all] = [0, 0, 0];
		for (const [x, p] of Object.entries(ways))
			for (const [y, q] of Object.entries(ways)) {
				all += p * q;
				const diff = Number(x) + a - Number(y) - d;
				if (diff > 0) win += p * q;
				else if (!diff) tie += p * q;
			}
		const again =
			!duel && (!s.settings.battle.defenderTies || (s.settings.rules.fog && s.map!.climate[b.hex] === 'fog'));
		return Math.round((again ? win / (all - tie) : win / all) * 100);
	});
	const vote = (mod: number) =>
		Object.values(s.votes).find((v) => v.subject.k === 'bonus' && v.subject.battle === id && v.subject.mod === mod);
	async function add() {
		if ((await lobby.run({ do: 'bonus', battle: id, add: { side, value, note } })).ok) note = '';
	}
	async function decide() {
		await lobby.run(duel ? { do: 'decide', battle: id, fate, artifact } : { do: 'decide', battle: id, city, destroy });
	}
	const title = (w: 'a' | 'd') => {
		const list = w === 'a' ? b.a : b.d;
		if (list.length) return name(list[0]);
		if (b.phase === 'choice' && b.winner !== w && b.losers.length) return b.losers.map(name).join(', ');
		return w === 'd' && b.city ? s.cities[b.city].name : '';
	};
	const rolled = (d: number[], m: number) => `${d.join('+')}${m ? signed(m) : ''} = ${d.reduce((x, y) => x + y, m)}`;
</script>

{#snippet half(which: 'a' | 'd')}
	{@const seat = s.seats[which === 'a' ? b.att : b.def]}
	{@const list = which === 'a' ? b.a : b.d}
	<section class="well flex-1 p-3">
		<header class="flex items-center gap-2">
			<Badge {seat} />
			<div class="min-w-0 flex-1">
				<p class="hint">{t(which === 'a' ? 'attacker' : 'defender')} · {seat?.name}</p>
				<h3 class="truncate">{title(which)}</h3>
			</div>
			{#if b.phase === 'bonuses'}<strong class="text-2xl">
					{signed(sum(s, b, which) + (duel && list[0] ? s.avatars[list[0]].level : 0))}
				</strong>{/if}
		</header>
		{#if list.length > 1}<p class="hint mt-1">{t('battle_then', { names: list.slice(1).map(name).join(', ') })}</p>{/if}
		{#if b.phase === 'bonuses'}
			<ul class="mt-2 space-y-1">
				{#if duel}<li class="flex justify-between">
						<span>{t('level')}</span><span class="tabular-nums">+{s.avatars[list[0]].level}</span>
					</li>{/if}
				{#each b.mods.filter((m) => m.side === which) as m (m.id)}
					{@const v = vote(m.id)}
					<li class="flex flex-wrap items-center gap-2" class:opacity-50={!m.on}>
						<label class="flex flex-1 items-center gap-2">
							<input
								type="checkbox"
								class="accent-accent size-4"
								checked={m.on}
								disabled={!part || m.fixed}
								onchange={() => lobby.run({ do: 'bonus', battle: id, mod: m.id })}
							/>
							<span class:line-through={!m.on}>{modName(m)}</span>
						</label>
						<span class="tabular-nums">{signed(m.value)}</span>
						{#if m.fixed}<Icon name="lock" size={14} label={t('settled')} />
						{:else if v}
							<span class="flex gap-1">
								{#if lobby.me && v.eligible.includes(lobby.me)}
									<button
										type="button"
										class="btn icon small"
										aria-pressed={v.ballots[lobby.me] === true}
										aria-label={t('bonus_counts')}
										title={t('bonus_counts')}
										onclick={() => lobby.run({ do: 'vote', vote: v.id, yes: true })}
									>
										<Icon name="check" size={14} />
									</button>
									<button
										type="button"
										class="btn icon small"
										aria-pressed={v.ballots[lobby.me] === false}
										aria-label={t('bonus_not')}
										title={t('bonus_not')}
										onclick={() => lobby.run({ do: 'vote', vote: v.id, yes: false })}
									>
										<Icon name="close" size={14} />
									</button>
								{:else}<Icon name="vote" size={16} />{/if}
							</span>
						{:else if part}<button
								type="button"
								class="btn icon small ghost"
								aria-label={t('bonus_vote')}
								title={t('bonus_vote')}
								onclick={() => lobby.run({ do: 'propose', subject: { k: 'bonus', battle: id, mod: m.id, on: m.on } })}
							>
								<Icon name="vote" size={16} />
							</button>{/if}
					</li>
				{:else}{#if !duel}<li class="hint">{t('no_bonus')}</li>{/if}{/each}
			</ul>
		{/if}
	</section>
{/snippet}

{#if b.phase === 'orders'}<FieldBattle {id} {onclose} />{:else}
	<Modal patient title={t(duel ? 'duel' : 'battle')} wide {onclose}>
		<p class="hint mb-3">{hexLine(s, b.hex)}</p>
		{#if report && b.field}<FieldReport
				f={b.field}
				rounds={report.data.rounds}
				from={report.data.from}
				names={report.data.names}
			/>{:else if last}
			{@const x = last.data}
			{#key last.seq}<div class="well appear mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
					<span class="flex items-center gap-2">
						<Dice values={x.da} size={30} /><span class="hint">:</span><Dice values={x.dd} size={30} delay={260} />
					</span>
					<p class="after-dice min-w-48 flex-1" style:--i={2}>
						{t(duel ? 'ev_duel_short' : 'ev_clash_short', {
							a: x.a,
							d: x.d,
							left: rolled(x.da, x.ma + (x.la ?? 0)),
							right: rolled(x.dd, x.md + (x.ld ?? 0)),
							won: x.won
						})}
					</p>
				</div>{/key}
		{/if}
		<div class="flex flex-col gap-3 sm:flex-row">{@render half('a')}{@render half('d')}</div>
		{#if b.phase === 'bonuses'}
			<p class="mt-3">
				{t('odds', { n: odds, name: name(b.a[0]) })} <span class="hint">{t(duel ? 'duel_how' : 'battle_how')}</span>
			</p>
			{#if part}
				<form class="mt-3 flex flex-wrap items-end gap-2" onsubmit={(e) => (e.preventDefault(), add())}>
					<label class="min-w-48 flex-1">
						<span class="label"><Term id="bonus" text={t('bonus_add')} /></span><input
							class="field"
							bind:value={note}
							maxlength="80"
							placeholder={t('bonus_eg')}
						/>
					</label>
					<select class="field !w-auto" bind:value={side} aria-label={t('bonus_side')}>
						<option value="a">{t('attacker')}</option><option value="d">{t('defender')}</option>
					</select>
					<select class="field !w-auto" bind:value aria-label={t('bonus_value')}>
						{#each [3, 2, 1, -1, -2, -3] as n (n)}<option value={n}>{signed(n)}</option>{/each}
					</select>
					<button class="btn" disabled={!note.trim()}>{t('add')}</button>
				</form>
			{/if}
			<p class="hint mt-3">
				{t('agree_state', { a: t(b.ok.a ? 'agreed' : 'agree_open'), d: t(b.ok.d ? 'agreed' : 'agree_open') })}
			</p>
		{:else if mine}
			<div class="mt-4 space-y-3">
				{#if duel}
					<fieldset>
						<legend class="label">{t('fate_of', { name: loser?.name ?? '' })}</legend>
						{#each ['spare', 'wound', 'slay'] as f (f)}<label class="flex items-start gap-2 py-1">
								<input type="radio" class="accent-accent mt-1.5" bind:group={fate} value={f} /><span>
									{t(`fate_${f}`)}<span class="hint block">{t(`fate_${f}_s`)}</span>
								</span>
							</label>{/each}
					</fieldset>
					{#if loot.length && fate !== 'slay'}
						<label class="block">
							<span class="label">{t('loot_one')}</span><select class="field" bind:value={artifact}>
								<option value="">{t('none')}</option>{#each loot as x (x.id)}<option value={x.id}>
										{x.name}
									</option>{/each}
							</select>
						</label>
					{/if}
				{:else}
					{#if b.winner === 'a' && b.city}
						<fieldset>
							<legend class="label">{t('city_fate', { name: s.cities[b.city].name })}</legend>
							{#each ['occupy', 'ruin', 'leave', 'erase'] as f (f)}<label class="flex items-start gap-2 py-1">
									<input type="radio" class="accent-accent mt-1.5" bind:group={city} value={f} /><span>
										{t(`city_${f}`)}{#if f === 'erase'}&nbsp;(<Points n={cityPrice} />){/if}<span class="hint block">
											{t(`city_${f}_s`)}
										</span>
									</span>
								</label>{/each}
						</fieldset>
					{/if}
					{#if b.losers.length}
						<fieldset>
							<legend class="label"><Say text={t('destroy_armies', { n: points(armyPrice) })} /></legend>
							{#each b.losers as x (x)}<label class="flex items-center gap-2 py-0.5">
									<input
										type="checkbox"
										class="accent-accent size-4"
										checked={destroy.includes(x)}
										onchange={() => (destroy = destroy.includes(x) ? destroy.filter((y) => y !== x) : [...destroy, x])}
									/>{name(x)}
								</label>{/each}
							<p class="hint">{t('destroy_note')}</p>
						</fieldset>
					{/if}
				{/if}
			</div>
		{:else}
			<p class="mt-4">{t('waiting_choice', { name: s.seats[b.winner === 'a' ? b.att : b.def]?.name ?? '' })}</p>
		{/if}
		{#snippet footer()}
			{#if b.phase === 'bonuses'}
				{#if lobby.isLead && lobby.me !== b.att && lobby.me !== b.def}<button
						type="button"
						class="btn"
						onclick={() => lobby.run({ do: 'agree', battle: id, force: true })}
					>
						{t('agree_force')}
					</button>{/if}
				{#if lobby.me === b.att || lobby.me === b.def}<button
						type="button"
						class="btn main"
						disabled={agreed && !both}
						onclick={() => lobby.run({ do: 'agree', battle: id })}
					>
						<Icon name="dice" />{t(agreed && !both ? 'agree_waiting' : 'agree')}
					</button>{/if}
			{:else if mine}
				<button type="button" class="btn main" onclick={decide}>
					{t('decide')}{#if price}&nbsp;· <Points n={price} />{/if}
				</button>
			{:else if lobby.isLead}
				<button type="button" class="btn" onclick={() => lobby.run({ do: 'decide', battle: id, force: true })}>
					{t('decide_force')}
				</button>
			{/if}
		{/snippet}
	</Modal>
{/if}
