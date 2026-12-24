<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/i18n.ts';
</script>

<svelte:head><title>{t('app_name')}</title></svelte:head>
<main class="prose-page text-center">
	<h1 class="mt-16">
		{t(page.status === 404 ? 'error_missing' : page.status === 403 ? 'error_forbidden' : 'error_title')}
	</h1>
	<p class="hint">
		{t(page.status === 404 ? 'error_missing_text' : page.status === 403 ? 'error_forbidden_text' : 'error_text')}
	</p>
	<p><a class="btn main" href="/">{t('home')}</a></p>
</main>
