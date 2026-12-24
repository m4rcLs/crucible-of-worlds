<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import Page from '#lib/components/Page.svelte';
	import { godKind, godName, godTitle, goalName } from '#lib/content/house.ts';
	import { GODS, reward, share } from '#lib/engine/gods.ts';
	import { RANKS, VALUE } from '#lib/engine/goals.ts';
	import { known, t } from '#lib/i18n.ts';
	/** Everything for a game with real cards, made to be printed. The lists are those of the app. */
	const ages = [0, 1, 2];
	const suits = { d: '♦', h: '♥', s: '♠' };
	const rank = (r: string) => (known(`table_rank_${r}`) ? t(`table_rank_${r}`) : r);
	const range = (from: number[], i: number) => {
		const last = from[i + 1] - 1;
		if (!from[i + 1]) return t('table_or_more', { n: from[i] });
		return last === from[i] ? String(last) : `${from[i]}–${last}`;
	};
	const steps = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
	const scales = [
		{ name: 'points', from: [0, 1, 3, 6, 9, 13], worth: (m: number) => reward(m, 4) },
		{ name: 'table_sentences', from: [0, 6, 13], worth: (m: number) => share(m, 4) }
	];
</script>

<svelte:head><meta name="description" content={t('table_text')} /></svelte:head>

{#snippet card(suit: 'd' | 'h' | 's', r: string)}
	<span class={['pip', { red: suit !== 's' }]}>{suits[suit]}&#xFE0E;&nbsp;{rank(r)}</span>
{/snippet}
{#snippet list(key: string, n: number, ordered = false)}
	<svelte:element this={ordered ? 'ol' : 'ul'}>
		{#each steps(n) as i (i)}<li>{t(`${key}_${i}`)}</li>{/each}
	</svelte:element>
{/snippet}
{#snippet scale(x: (typeof scales)[number])}
	<table class="scale">
		<tbody>
			<tr>
				<th scope="row">{t('table_marks')}</th>
				{#each x.from as m, i (m)}<td>{range(x.from, i)}</td>{/each}
			</tr>
			<tr>
				<th scope="row">{t(x.name)}</th>
				{#each x.from as m (m)}<td><strong>{x.worth(m)}</strong></td>{/each}
			</tr>
		</tbody>
	</table>
{/snippet}

<Page title={t('table')} wide>
	<div class="table-rules">
		<section class="rules">
			<p class="intro">{t('table_text')}</p>
			<p class="no-print flex flex-wrap items-center gap-x-4 gap-y-2">
				<button type="button" class="btn primary" onclick={() => print()}>
					<Icon name="book" size={18} />{t('table_print')}
				</button>
				<span class="hint">{t('table_print_hint')}</span>
			</p>
			<nav class="no-print flex flex-wrap gap-2" aria-label={t('table')}>
				{#each ages as age (age)}<a class="chip" href="#age-{age + 1}">{t(`age_${age}`)}</a>{/each}
				<a class="chip" href="#tally">{t('table_tally')}</a>
			</nav>
			<div class="columns">
				<div>
					<h2>{t('table_need')}</h2>
					{@render list('table_need', 4)}
					<p>{t('table_same')}</p>
				</div>
				<div>
					<h2>{t('table_draw')}</h2>
					{@render list('table_draw', 4, true)}
				</div>
				<div>
					<h2>{t('table_feed')}</h2>
					<p>{t('table_feed_text')}</p>
					{@render list('table_feed', 5)}
				</div>
				<div>
					<h2>{t('table_reveal')}</h2>
					<p>{t('table_reveal_text')}</p>
					{@render scale(scales[0])}
					<p>{t('table_reveal_end')}</p>
					{@render scale(scales[1])}
				</div>
				<div>
					<h2>{t('table_lay')}</h2>
					{@render list('table_lay', 3, true)}
				</div>
				<div>
					<h2>{t('table_goal')}</h2>
					{@render list('table_goal', 4, true)}
				</div>
				<div>
					<h2>{t('table_limits')}</h2>
					{@render list('table_limit', 6)}
				</div>
			</div>
		</section>

		{#each ages as age (age)}
			<section class="age" id="age-{age + 1}">
				<h2>{t(`age_${age}`)}</h2>
				<table class="gods">
					<thead>
						<tr>
							<th scope="col">{t('table_card')}</th>
							<th scope="col">{t('table_god')}</th>
							<th scope="col">{t('table_fed')}</th>
							<th scope="col" class="n">{t('table_marks')}</th>
						</tr>
					</thead>
					<tbody>
						{#each GODS[age] as god, i (i)}
							<tr>
								<td>{@render card('d', RANKS[i])}</td>
								<th scope="row">{godTitle(age, i)} <span class="hint">{godKind(age, i)}</span></th>
								<td>{t(`god_${age}_${i}_f`)} <em class="hint">{t(`god_${age}_${i}_c`)}.</em></td>
								<td class="n"><strong>{god.marks}</strong></td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if age === 2}<p class="hint">{t('table_prophecy')}</p>{/if}
				<div class="goals">
					{#each ['h', 's'] as const as suit (suit)}
						<div>
							<h3>{t(suit === 'h' ? 'table_simple' : 'table_builds')}</h3>
							<ul>
								{#each RANKS as r (r)}
									<li>
										{@render card(suit, r)}
										<span><strong>{goalName(age, suit + r)}.</strong> {t(`goal_${age}_${suit}${r}_s`)}</span>
										<strong class="n" title={t('points')}>{VALUE[age][suit + r]}</strong>
									</li>
								{/each}
							</ul>
						</div>
					{/each}
				</div>
			</section>
		{/each}

		<section class="age" id="tally">
			<h2>{t('table_tally')}</h2>
			<p class="hint">{t('table_tally_text')}</p>
			<div class="tally">
				{#each ages as age (age)}
					<table>
						<caption>{t(`age_${age}`)}</caption>
						<tbody>
							{#each GODS[age] as god, i (i)}
								<tr>
									<td>{@render card('d', RANKS[i])}</td>
									<th scope="row">{godName(age, i)} <small>{god.marks}</small></th>
									<td class="room"></td>
								</tr>
							{/each}
						</tbody>
					</table>
				{/each}
			</div>
		</section>
	</div>
</Page>

<style>
	.table-rules :global(ol) {
		list-style: decimal;
		margin: 0.6rem 0;
		padding-left: 1.3rem;
	}
	.table-rules li + li {
		margin-top: 0.2rem;
	}
	.intro {
		max-width: 44rem;
	}
	.columns {
		columns: 2 22rem;
		column-gap: 2.5rem;
	}
	.columns > div {
		break-inside: avoid;
		padding-top: 1.2rem;
	}
	.columns h2 {
		margin-top: 0;
	}
	.age {
		margin-top: 3rem;
		scroll-margin-top: 1rem;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		text-align: left;
		vertical-align: baseline;
		padding: 0.35rem 0.75rem 0.35rem 0;
		border-bottom: 1px solid var(--line);
		font-weight: 400;
	}
	th[scope='row'] {
		font-weight: 700;
	}
	thead th {
		color: var(--muted);
		font-size: 0.875rem;
	}
	.n {
		text-align: right;
		padding-right: 0;
		font-variant-numeric: lining-nums tabular-nums;
	}
	.pip {
		white-space: nowrap;
		font-weight: 700;
	}
	.red {
		color: var(--bad);
	}
	.scale {
		margin: 0.6rem 0;
	}
	.scale td {
		text-align: center;
		padding-inline: 0.25rem;
	}
	.goals {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: 0 2.5rem;
		margin-top: 1rem;
	}
	.goals ul {
		list-style: none;
		padding: 0;
	}
	.goals li {
		display: grid;
		grid-template-columns: 4.2rem 1fr 1.2rem;
		gap: 0.25rem;
		margin: 0;
		padding: 0.35rem 0;
		border-bottom: 1px solid var(--line);
	}
	.tally {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: 1.5rem 2rem;
	}
	.tally caption {
		text-align: left;
		font-family: var(--font-serif);
		font-weight: 600;
		font-size: 1.1rem;
	}
	.tally th,
	.tally .pip {
		white-space: nowrap;
	}
	.tally small {
		color: var(--muted);
		font-weight: 400;
	}
	.tally td:first-child {
		width: 4.2rem;
	}
	.tally .room {
		width: 55%;
	}
	@media (max-width: 40rem) {
		/* The god and what feeds it stand below each other. */
		.gods thead {
			display: none;
		}
		.gods tr {
			display: grid;
			grid-template-columns: 4.2rem 1fr 1.2rem;
			gap: 0 0.25rem;
			padding: 0.5rem 0;
			border-bottom: 1px solid var(--line);
		}
		.gods td,
		.gods th {
			border: 0;
			padding: 0;
		}
		.gods td:nth-child(3) {
			grid-area: 2 / 2;
		}
		.gods td:nth-child(4) {
			grid-area: 1 / 3;
		}
	}
	@media print {
		.no-print {
			display: none;
		}
		.table-rules {
			font-size: 8.6pt;
			line-height: 1.28;
		}
		.columns {
			columns: 2;
			column-gap: 8mm;
		}
		.columns > div {
			padding-top: 2.5mm;
		}
		.table-rules h2 {
			font-size: 13pt;
			margin: 0 0 1mm;
		}
		.table-rules h3 {
			font-size: 10.5pt;
		}
		.table-rules p,
		.table-rules :global(ul),
		.table-rules :global(ol) {
			margin: 1mm 0;
		}
		.table-rules .hint,
		thead th {
			font-size: 8pt;
		}
		.age {
			break-before: page;
			margin: 0;
		}
		th,
		td {
			padding: 0.7mm 2mm 0.7mm 0;
		}
		.goals {
			grid-template-columns: 1fr 1fr;
			gap: 0 8mm;
			margin-top: 2mm;
		}
		.goals li {
			grid-template-columns: 12mm 1fr 4mm;
			padding: 0.7mm 0;
			break-inside: avoid;
		}
		.tally {
			grid-template-columns: 1fr;
			gap: 5mm;
		}
		.tally th,
		.tally td {
			padding-block: 1.15mm;
			font-size: 10pt;
		}
		.tally td:first-child {
			width: 16mm;
		}
		.tally .room {
			width: 75%;
		}
		tr {
			break-inside: avoid;
		}
	}
</style>
