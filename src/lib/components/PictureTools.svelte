<script lang="ts">
	import { api, getLobby } from '#lib/client/lobby.svelte.ts';
	import { fit, paint, shrink, square, type Crop } from '#lib/client/pictures.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { ui } from '#lib/client/ui.svelte.ts';
	import type { Ref } from '#lib/engine/index.ts';
	import type { MapRef } from '#lib/shared.ts';
	import { t } from '#lib/i18n.ts';
	import Icon from './Icon.svelte';
	import Modal from './Modal.svelte';
	/** Adds, changes, removes and reports the picture of a creation. */
	let {
		of,
		name,
		mine,
		whole = false
	}: {
		of: Ref | MapRef;
		name: string;
		mine: boolean;
		/** Takes the photo as it is, for the drawn map. */
		whole?: boolean;
	} = $props();
	const lobby = getLobby();
	const has = $derived(!!lobby.picture(of));
	const path = $derived(`/api/l/${lobby.id}/picture/${of.t}:${of.id}`);
	const RULES = ['own', 'people', 'law', 'seen', 'removed'] as const;

	let input: HTMLInputElement;
	let notice = $state(false);
	let agreed = $state(false);
	let image = $state.raw<ImageBitmap | null>(null);
	let crop = $state<Crop>({ x: 0.5, y: 0.5, zoom: 1 });
	let canvas = $state<HTMLCanvasElement>();
	let busy = $state(false);
	let report = $state<string | null>(null);

	const begin = () => (lobby.pictures.agreed ? input.click() : ((agreed = false), (notice = true)));
	async function agree() {
		try {
			lobby.pictures = await api(`/api/l/${lobby.id}/pictures`, 'POST', { agree: true });
			notice = false;
			input.click();
		} catch {
			toast(t('offline'), true);
		}
	}
	async function choose() {
		const f = input.files?.[0];
		input.value = '';
		if (!f) return;
		try {
			if (f.size > 40_000_000) throw new Error('size');
			crop = { x: 0.5, y: 0.5, zoom: 1 };
			image = await createImageBitmap(f);
			if (whole) await save();
		} catch {
			toast(t('picture_unreadable'), true);
		}
	}
	$effect(() => {
		if (canvas && image && !whole) paint(canvas, image, crop);
	});
	/** Moves the section by a part of its own size. */
	function move(dx: number, dy: number) {
		if (!image) return;
		const { x, y, side } = square(image.width, image.height, crop);
		const next = { ...crop, x: (x + side / 2 + dx * side) / image.width, y: (y + side / 2 + dy * side) / image.height };
		const q = square(image.width, image.height, next);
		crop = { ...next, x: (q.x + side / 2) / image.width, y: (q.y + side / 2) / image.height };
	}
	const keys: Record<string, [number, number]> = {
		ArrowLeft: [-0.05, 0],
		ArrowRight: [0.05, 0],
		ArrowUp: [0, -0.05],
		ArrowDown: [0, 0.05]
	};
	async function save() {
		if (!image) return;
		busy = true;
		try {
			const b = await (whole ? fit(image) : shrink(image, crop));
			if (!b) throw new Error('file');
			const r = await fetch(path, { method: 'POST', headers: { 'content-type': b.type }, body: b });
			if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message ?? '');
			image = null;
		} catch (e: any) {
			const known = ['off', 'full', 'disk', 'file', 'size', 'rights'].includes(e.message);
			toast(t(known ? `picture_no_${e.message}` : 'offline'), true);
			if (whole) image = null;
		} finally {
			busy = false;
		}
	}
	async function remove() {
		if (!confirm(t('picture_remove_confirm'))) return;
		await api(path, 'DELETE').catch(() => toast(t('offline'), true));
	}
	async function send() {
		const body = { reason: report, picture: `${of.t}:${of.id}` };
		const ok = await api(`/api/l/${lobby.id}/report`, 'POST', body).catch(() => null);
		report = ok ? null : report;
		toast(t(ok ? 'report_sent' : 'offline'), !ok);
	}
</script>

<input
	bind:this={input}
	type="file"
	accept="image/*"
	hidden
	data-testid="picture-file"
	onchange={choose}
	aria-label={t('picture_add')}
/>
{#if has}<button type="button" class="btn small" onclick={() => (ui.picture = { of, name })}>
		<Icon name="enlarge" size={16} />{t('picture_large')}
	</button>{/if}
{#if mine && lobby.pictures.on}<button type="button" class="btn small" disabled={busy} onclick={begin}>
		<Icon name="picture" size={16} />{t(has ? 'picture_change' : whole ? 'paper_map_add' : 'picture_add')}
	</button>{/if}
{#if has}
	{#if mine}<button type="button" class="btn small" onclick={remove}>
			<Icon name="trash" size={16} />{t('picture_remove')}
		</button>{/if}
	<button type="button" class="btn small ghost" onclick={() => (report = '')}>
		<Icon name="flag" size={16} />{t('picture_report')}
	</button>
{/if}

{#if notice}
	<Modal title={t('picture_rules')} onclose={() => (notice = false)}>
		<p>{t('picture_rules_intro')}</p>
		<ul class="my-3 list-disc space-y-1.5 pl-5">
			{#each RULES as r (r)}<li>{t(`picture_rule_${r}`)}</li>{/each}
		</ul>
		<label class="flex items-start gap-2.5">
			<input type="checkbox" class="accent-accent mt-1 size-5 shrink-0" bind:checked={agreed} />
			<span>{t('picture_agree')}</span>
		</label>
		<p class="hint mt-3">{t('picture_agree_note')} <a href="/privacy">{t('privacy')}</a></p>
		{#snippet footer()}<button type="button" class="btn main" disabled={!agreed} onclick={agree}>
				{t('picture_choose')}
			</button>{/snippet}
	</Modal>
{/if}
{#if image && !whole}
	<Modal title={t('picture_crop')} onclose={() => (image = null)}>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			role="application"
			aria-label={t('picture_crop_note')}
			tabindex="0"
			class="border-line mx-auto aspect-square w-full max-w-72 cursor-move touch-none overflow-hidden rounded-lg border"
			onpointerdown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
			onpointermove={(e) => {
				const w = e.currentTarget.clientWidth;
				if (e.currentTarget.hasPointerCapture(e.pointerId)) move(-e.movementX / w, -e.movementY / w);
			}}
			onkeydown={(e) => {
				if (!keys[e.key]) return;
				e.preventDefault();
				move(...keys[e.key]);
			}}
		>
			<canvas bind:this={canvas} width="512" height="512" class="block h-full w-full"></canvas>
		</div>
		<label class="mx-auto mt-3 block max-w-72">
			<span class="label">{t('picture_zoom')}</span>
			<input type="range" class="accent-accent w-full" min="1" max="5" step="0.05" bind:value={crop.zoom} />
		</label>
		<p class="hint mt-2 text-center">{t('picture_crop_note')}</p>
		{#snippet footer()}<button type="button" class="btn main" disabled={busy} onclick={save}>
				{t('save')}
			</button>{/snippet}
	</Modal>
{/if}
{#if report !== null}
	<Modal title={t('picture_report')} onclose={() => (report = null)}>
		<p class="hint mb-2">{t('picture_report_note')}</p>
		<textarea class="field" bind:value={report} maxlength="2000" aria-label={t('picture_report_why')}></textarea>
		{#snippet footer()}<button type="button" class="btn main" onclick={send}>
				<Icon name="flag" size={16} />{t('send')}
			</button>{/snippet}
	</Modal>
{/if}
