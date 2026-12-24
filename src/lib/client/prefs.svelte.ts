import { browser } from '$app/env';
import type { Look } from '#lib/map/ink.ts';
import { allLayers, type Layers, type Motion } from '#lib/map/view.ts';

export type Theme = 'auto' | 'light' | 'dark';
interface Saved {
	look: Look;
	motion: Motion;
	layers: Layers;
	/** Introductions that were already read. */
	seen: string[];
	name: string;
	worlds: { id: string; name: string; at: number }[];
	/** Story questions: whether they appear, and which ones this browser has already asked. */
	questions: boolean;
	asked: string[];
}
const KEY = 'crucible';

function read(): Saved {
	const still = browser && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const base: Saved = {
		look: 'clean',
		motion: still ? 'still' : 'full',
		layers: { ...allLayers },
		seen: [],
		name: '',
		worlds: [],
		questions: true,
		asked: []
	};
	if (!browser) return base;
	try {
		const old = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		return { ...base, ...old, layers: { ...base.layers, ...old.layers } };
	} catch {
		return base;
	}
}

/** Personal display settings. They stay in this browser and never reach the server. */
class Prefs {
	look = $state<Look>('clean');
	motion = $state<Motion>('full');
	layers = $state<Layers>({ ...allLayers });
	seen = $state<string[]>([]);
	name = $state('');
	worlds = $state<Saved['worlds']>([]);
	questions = $state(true);
	asked = $state<string[]>([]);
	theme = $state<Theme>('auto');
	constructor() {
		Object.assign(this, read());
		if (!browser) return;
		this.theme = (document.documentElement.dataset.theme as Theme) ?? 'auto';
		document.documentElement.dataset.motion = this.motion;
	}
	save() {
		if (!browser) return;
		const { look, motion, layers, seen, name, worlds, questions, asked } = this;
		// The server needs to know as well, so that a page is already still when it arrives.
		if (document.documentElement.dataset.motion !== motion) {
			document.documentElement.dataset.motion = motion;
			document.cookie = `motion=${motion}; path=/; max-age=31536000; samesite=lax`;
		}
		try {
			localStorage.setItem(KEY, JSON.stringify({ look, motion, layers, seen, name, worlds, questions, asked }));
		} catch {
			/* Private windows may forbid it. */
		}
	}
	setTheme(t: Theme) {
		const root = document.documentElement;
		const set = () => {
			this.theme = t;
			root.dataset.theme = t;
		};
		if (t === this.theme || this.motion === 'still' || !document.startViewTransition) set();
		else {
			root.dataset.swap = 'theme';
			document.startViewTransition(set).finished.finally(() => delete root.dataset.swap);
		}
		document.cookie = `theme=${t}; path=/; max-age=31536000; samesite=lax`;
	}
	visit(id: string, name: string) {
		this.worlds = [{ id, name, at: Date.now() }, ...this.worlds.filter((w) => w.id !== id)].slice(0, 50);
		this.save();
	}
	forget(id: string) {
		this.worlds = this.worlds.filter((w) => w.id !== id);
		this.save();
	}
	/** Remembers a story question, so that a world never hears it twice. */
	ask(key: string) {
		this.asked = [...this.asked, key].slice(-500);
		this.save();
	}
	done(what: string) {
		if (!this.seen.includes(what)) this.seen = [...this.seen, what];
		this.save();
	}
}
export const prefs = new Prefs();
