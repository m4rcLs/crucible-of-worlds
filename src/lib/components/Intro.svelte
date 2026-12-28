<script lang="ts">
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	import Rich from './Rich.svelte';
	let { onclose }: { onclose: () => void } = $props();
	const steps = [
		['1', 'world'],
		['2', 'dice'],
		['3', 'power'],
		['4', 'peoples'],
		['5', 'vote'],
		['6', 'help']
	];
	let at = $state(0);
	let open = $state(true);
</script>

<Modal patient bind:open title={t('intro')} {onclose}>
	<div class="min-h-52" aria-live="polite">
		{#key at}<div class="from-right flex gap-4">
				<span class="text-accent"><Icon name={steps[at][1]} size={44} /></span>
				<div>
					<h3 class="text-xl">{t(`intro_${steps[at][0]}`)}</h3>
					<p class="mt-2 text-lg whitespace-pre-line"><Rich text={t(`intro_${steps[at][0]}_text`)} /></p>
				</div>
			</div>{/key}
	</div>
	{#snippet footer()}
		<span class="hint mr-auto self-center">{at + 1} / {steps.length}</span>
		<button type="button" class="btn ghost" onclick={() => (open = false)}>{t('skip_intro')}</button>
		{#if at}<button type="button" class="btn" onclick={() => at--}>{t('back')}</button>{/if}
		<button type="button" class="btn main" onclick={() => (at < steps.length - 1 ? at++ : (open = false))}>
			{t(at < steps.length - 1 ? 'next' : 'intro_go')}
		</button>
	{/snippet}
</Modal>
