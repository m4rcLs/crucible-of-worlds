import type { Attachment } from 'svelte/attachments';

export interface TipContent {
	title?: string;
	text: string;
	/** Lines such as a price list. */
	rows?: [string, string][];
	glossary?: string;
}
type Source = TipContent | string | null | undefined | (() => TipContent | string | null | undefined);

/** The one tooltip that is open, if any. */
export const tips = $state<{ open: (TipContent & { x: number; y: number; below: boolean }) | null }>({ open: null });
let timer: ReturnType<typeof setTimeout> | undefined;
let owner: Element | null = null;

export function hideTip(delay = 0) {
	clearTimeout(timer);
	timer = setTimeout(() => {
		tips.open = null;
		owner = null;
	}, delay);
}
export const keepTip = () => clearTimeout(timer);

/** Shows an explanation on hover, on keyboard focus, and on tap if `tap` is set. */
export function tip(source: Source, tap = false): Attachment<HTMLElement | SVGElement> {
	return (node) => {
		const show = () => {
			const c = typeof source === 'function' ? source() : source;
			if (!c) return;
			const content = typeof c === 'string' ? { text: c } : c;
			const b = node.getBoundingClientRect();
			const below = b.top < 200;
			owner = node;
			tips.open = { ...content, x: b.left + b.width / 2, y: below ? b.bottom + 8 : b.top - 8, below };
		};
		const later = (e: PointerEvent) => {
			if (e.pointerType === 'touch') return;
			clearTimeout(timer);
			timer = setTimeout(show, tips.open ? 60 : 320);
		};
		const focus = () => node.matches(':focus-visible') && (clearTimeout(timer), show());
		const click = (e: Event) => {
			if (!tap) return hideTip();
			e.preventDefault();
			e.stopPropagation();
			clearTimeout(timer);
			if (owner === node && tips.open) hideTip();
			else show();
		};
		const leave = () => hideTip(160);
		node.addEventListener('pointerenter', later as EventListener);
		node.addEventListener('pointerleave', leave);
		node.addEventListener('focus', focus);
		node.addEventListener('blur', leave);
		node.addEventListener('click', click);
		return () => {
			node.removeEventListener('pointerenter', later as EventListener);
			node.removeEventListener('pointerleave', leave);
			node.removeEventListener('focus', focus);
			node.removeEventListener('blur', leave);
			node.removeEventListener('click', click);
			if (owner === node) hideTip();
		};
	};
}
