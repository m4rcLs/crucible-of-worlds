<script lang="ts">
	import { ui } from '#lib/client/ui.svelte.ts';
	import { t } from '#lib/i18n.ts';
</script>

<footer class="hint flex flex-wrap items-center justify-center gap-x-5 gap-y-1 p-6 print:hidden">
	<a href="/help">{t('help')}</a>
	<a href="/table">{t('table')}</a>
	<a href="/statistics">{t('numbers')}</a>
	<a href="/credits">{t('credits')}</a>
	<a href="/privacy">{t('privacy')}</a>
	<a href="/imprint">{t('imprint')}</a>
	<button type="button" class="underline" onclick={() => (ui.display = true)}>{t('display')}</button>
</footer>
