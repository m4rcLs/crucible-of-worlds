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
		worlds: []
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
	theme = $state<Theme>('auto');
	constructor() {
		Object.assign(this, read());
		if (browser) this.theme = (document.documentElement.dataset.theme as Theme) ?? 'auto';
	}
	save() {
		if (!browser) return;
		const { look, motion, layers, seen, name, worlds } = this;
		try {
			localStorage.setItem(KEY, JSON.stringify({ look, motion, layers, seen, name, worlds }));
		} catch {
			/* Private windows may forbid it. */
		}
	}
	setTheme(t: Theme) {
		this.theme = t;
		document.documentElement.dataset.theme = t;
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
	done(what: string) {
		if (!this.seen.includes(what)) this.seen = [...this.seen, what];
		this.save();
	}
}
export const prefs = new Prefs();
