<script lang="ts">
	import { ui } from '#lib/client/ui.svelte.ts';
	import { t } from '#lib/i18n.ts';
	import DisplayChoices from './DisplayChoices.svelte';
	import Modal from './Modal.svelte';
</script>

<Modal bind:open={ui.display} title={t('display')}><DisplayChoices /></Modal>
