import { backOut, cubicOut } from 'svelte/easing';
import { flip, type FlipParams } from 'svelte/animate';
import { slide, type TransitionConfig } from 'svelte/transition';
import { prefs } from './prefs.svelte.ts';

/** True when nothing should move: chosen in the app or asked for by the system. */
export const still = () =>
	typeof window === 'undefined' || prefs.motion === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches;

const none: TransitionConfig = { duration: 0 };

/** Comes up softly and goes the same way. */
export const rise = (_: Element, { y = 12, duration = 260, delay = 0 } = {}): TransitionConfig =>
	still()
		? none
		: {
				duration,
				delay,
				easing: cubicOut,
				css: (t, u) => `opacity: ${t}; transform: translateY(${u * y}px) scale(${1 - u * 0.02})`
			};
/** Pops up with a little swing, for things that want attention. */
export const pop = (_: Element, { duration = 380 } = {}): TransitionConfig =>
	still()
		? none
		: { duration, easing: backOut, css: (t) => `opacity: ${Math.min(1, t * 1.6)}; transform: scale(${0.8 + t * 0.2})` };
/** Makes room for itself in a list. With `on: false` it is simply there. */
export const unfold = (node: Element, { on = true, duration = 300 } = {}): TransitionConfig =>
	still() || !on ? none : slide(node, { duration, easing: cubicOut });
/** The others in a list move to their new places. */
export const settle = (node: Element, at: { from: DOMRect; to: DOMRect }, p: FlipParams = {}) =>
	still() ? none : flip(node, at, { duration: 380, easing: cubicOut, ...p });

/** Keeps the marker of a ".glide" group on its chosen child. */
export function glide(node: HTMLElement) {
	const put = () => {
		const x = node.querySelector<HTMLElement>('[aria-current="true"], [aria-selected="true"], [aria-pressed="true"]');
		const set = (k: string, v: string) => node.style.setProperty(k, v);
		set('--o', x ? '1' : '0');
		if (!x) return;
		set('--x', `${x.offsetLeft}px`);
		set('--y', `${x.offsetTop}px`);
		set('--w', `${x.offsetWidth}px`);
		set('--h', `${x.offsetHeight}px`);
	};
	put();
	// The first position is not a movement.
	const first = requestAnimationFrame(() => requestAnimationFrame(() => (node.dataset.ready = '')));
	const change = new MutationObserver(put);
	change.observe(node, {
		subtree: true,
		childList: true,
		characterData: true,
		attributeFilter: ['aria-current', 'aria-selected', 'aria-pressed']
	});
	const size = new ResizeObserver(put);
	size.observe(node);
	return () => {
		cancelAnimationFrame(first);
		change.disconnect();
		size.disconnect();
	};
}
