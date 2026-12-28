import { createContext } from 'svelte';
import {
	alive,
	areaSteps,
	cityAt,
	cost,
	hexesOf,
	livingAvatars,
	total,
	tryAction,
	type Action,
	type CostItem,
	type Decision,
	type Game,
	type Ref
} from '#lib/engine/index.ts';
import { area, connected, distance, neighbours } from '#lib/engine/hex.ts';
import { t } from '#lib/i18n.ts';
import type { Lobby } from './lobby.svelte.ts';
import { toast } from './toast.svelte.ts';

export type Mode = 'area' | 'path' | 'hex' | 'to' | 'thing' | null;

/** The action a player is putting together: chosen power, details and places on the map. */
export class Tool {
	private lobby: Lobby;
	key = $state<string | null>(null);
	/** Details from the form. */
	a = $state<Record<string, any>>({});
	target = $state('');
	hexes = $state.raw<number[]>([]);
	size = $state(3);
	/** Single hexes instead of the ready-made shape. */
	free = $state(false);
	hover = $state(-1);

	constructor(lobby: Lobby) {
		this.lobby = lobby;
	}
	get s(): Game {
		return this.lobby.s;
	}
	start(key: string, a: Record<string, any> = {}, target = '', hexes: number[] = []) {
		const same = this.key === key;
		this.key = key;
		this.a = { ...first(key), ...(same && !Object.keys(a).length ? $state.snapshot(this.a) : {}), ...a };
		this.target = target;
		this.hexes = hexes;
		this.size = this.s.settings.map.area;
		this.free = false;
	}
	stop() {
		this.key = null;
		this.hexes = [];
		this.hover = -1;
	}
	mode = $derived.by((): Mode => {
		const t = this.a.task;
		switch (this.key) {
			case 'shapeLand':
				return this.a.what === 'river' ? 'path' : this.a.what === 'landmark' ? 'hex' : 'area';
			case 'shapeClimate':
			case 'purifyLand':
			case 'corruptLand':
			case 'catastrophe':
				return 'area';
			case 'createRace':
			case 'createSubrace':
			case 'createAvatar':
			case 'createOrder':
			case 'resurrect':
				return 'hex';
			case 'commandRace':
				return t === 'city' ? 'hex' : t === 'settle' ? 'area' : t === 'march' ? 'to' : null;
			case 'commandOrder':
				return t === 'march' || t === 'move' ? 'to' : null;
			case 'commandAvatar':
				return t === 'move' || t === 'march' ? 'to' : null;
			case 'purify':
			case 'corrupt':
			case 'advance':
			case 'event':
				return 'thing';
		}
		return null;
	});
	/** The action exactly as it will be sent. */
	action = $derived.by((): Action | null => {
		if (!this.key) return null;
		const { what, by, ...rest } = $state.snapshot(this.a) as Record<string, any>;
		const a: Action = { do: this.key };
		for (const [k, v] of Object.entries(rest)) if (v !== '' && v !== null && v !== undefined) a[k] = v;
		if (by) a.via = by;
		if (a.refers) {
			const [kind, ref] = a.refers.split(':');
			a.refers = { t: kind, id: ref };
		}
		const [t, id] = this.target.split(':');
		const target: Ref | undefined = id ? { t: t as Ref['t'], id } : undefined;
		const one = this.hexes[0];
		switch (this.key) {
			case 'shapeLand':
				delete a.river;
				if (what === 'river') a.river = true;
				if (what !== 'landmark') delete a.landmark;
				if (what !== 'terrain') delete a.terrain;
				if (what !== 'river') delete a.extend;
				if (what === 'terrain') delete a.name;
				a.hexes = [...this.hexes];
				a.size = what === 'landmark' ? this.s.settings.map.area : what === 'river' ? this.riverSize : this.size;
				break;
			case 'purifyLand':
			case 'corruptLand':
				a.do = 'alignLand';
				a.dir = this.key === 'purifyLand' ? 1 : -1;
				a.hexes = [...this.hexes];
				a.size = this.size;
				break;
			case 'shapeClimate':
			case 'catastrophe':
				a.hexes = [...this.hexes];
				a.size = this.size;
				break;
			case 'purify':
			case 'corrupt':
				a.do = 'align';
				a.dir = this.key === 'purify' ? 1 : -1;
				a.target = target;
				if (target?.t !== 'race') delete a.whole;
				break;
			case 'advance':
			case 'event':
				a.target = target;
				break;
			case 'commandRace':
				if (a.task === 'settle') a.hexes = [...this.hexes];
				if (a.task === 'city') a.hex = one;
				if (a.task === 'march') a.to = one;
				break;
			case 'commandOrder':
			case 'commandAvatar':
				if (this.mode === 'to') a.to = one;
				break;
			case 'resurrect':
			case 'createOrder':
				if (one !== undefined) a.hex = one;
				break;
			case 'createRace':
			case 'createSubrace':
			case 'createAvatar':
				a.hex = one;
		}
		if (a.task !== 'march') delete a.attack;
		return a;
	});
	private riverSize = $derived.by(() => {
		const { area: size } = this.s.settings.map;
		return this.hexes.length <= size ? size : ([3, 7, 19].find((n) => n >= this.hexes.length && n >= size) ?? 19);
	});
	private longest = $derived(Math.max(...areaSteps(this.s).map((x) => x.size)));
	/** How many hexes are chosen and how many can be, where they are chosen one by one. */
	count = $derived.by((): { n: number; max: number } | null => {
		if (this.mode === 'area' && this.free) return { n: this.hexes.length, max: this.size };
		return this.mode === 'path' ? { n: this.hexes.length, max: this.longest } : null;
	});
	items = $derived.by((): CostItem[] => (this.action && this.lobby.me ? cost(this.s, this.lobby.me, this.action) : []));
	price = $derived(total(this.items));
	/** Result of a trial run in the browser. The server decides again with the same rules. */
	check = $derived.by((): Decision | null => {
		if (!this.action || !this.lobby.me) return null;
		try {
			return tryAction(this.s, this.lobby.me, this.action);
		} catch {
			return { ok: false, code: 'bad', params: {} };
		}
	});
	/** Gods of the age that this would feed. */
	feeds = $derived.by((): number[] =>
		this.check?.ok ? [...new Set(this.check.events.flatMap((e) => (e.data.fed ?? []) as number[]))] : []
	);
	brush = $derived.by((): number[] => {
		if (this.hover < 0 || !this.s.map) return [];
		if (this.mode === 'area' && !this.free) return area(this.s.map, this.hover, this.size);
		return this.mode && this.mode !== 'thing' ? [this.hover] : [];
	});

	/** A click on the map. Returns false if the tool has no use for it. */
	pick(hex: number): boolean {
		const m = this.s.map!;
		switch (this.mode) {
			case 'area': {
				if (!this.free) {
					const next = area(m, hex, this.size);
					// The same place again lets go of it.
					this.hexes = next.join() === this.hexes.join() ? [] : next;
					return true;
				}
				const has = this.hexes.includes(hex);
				if (has) this.hexes = this.hexes.filter((h) => h !== hex);
				else if (this.hexes.length >= this.size) toast(t('pick_full', { n: this.size }));
				else if (!connected(m, [...this.hexes, hex])) toast(t('x_connected'));
				else this.hexes = [...this.hexes, hex];
				return true;
			}
			case 'path': {
				const last = this.hexes.at(-1);
				if (hex === last) this.hexes = this.hexes.slice(0, -1);
				else if (last === undefined) this.hexes = [hex];
				else if (this.hexes.includes(hex)) this.hexes = this.hexes.slice(0, this.hexes.indexOf(hex) + 1);
				else if (this.hexes.length >= this.longest) toast(t('pick_full', { n: this.longest }));
				else if (!neighbours(m, last).includes(hex)) toast(t('pick_apart'));
				else this.hexes = [...this.hexes, hex];
				return true;
			}
			case 'hex':
			case 'to':
				this.hexes = this.hexes[0] === hex ? [] : [hex];
				return true;
			case 'thing': {
				const s = this.s;
				const city = cityAt(s, hex);
				const avatar = livingAvatars(s).find((v) => v.hex === hex);
				const race = m.owner[hex];
				const here = [
					city && `city:${city.id}`,
					this.key !== 'advance' && avatar && `avatar:${avatar.id}`,
					race && `race:${race}`
				].filter(Boolean) as string[];
				if (!here.length) return false;
				// Another click on the same place moves on to the next thing there.
				this.target = here[(here.indexOf(this.target) + 1) % here.length];
				return true;
			}
		}
		return false;
	}
	/** Hexes that make sense, if there is a clear limit. Everything else is dimmed. */
	targets = $derived.by((): Set<number> | null => {
		const s = this.s;
		const m = s.map;
		if (!m || !this.key) return null;
		const near = (from: number[], far: number, ok: (h: number) => boolean) => {
			const out = new Set<number>();
			for (let h = 0; h < m.terrain.length; h++) if (ok(h) && from.some((f) => distance(m, f, h) <= far)) out.add(h);
			return out;
		};
		const race = this.a.race as string | undefined;
		if (this.key === 'commandRace' && race && (this.a.task === 'city' || this.a.task === 'settle')) {
			const land = hexesOf(s, race);
			if (!land.length || this.a.by) return null;
			const free = (h: number) => !m.owner[h] || m.owner[h] === race;
			return near(
				land,
				Math.max(1, this.a.task === 'city' ? s.settings.map.area : 2),
				(h) => free(h) && (this.a.task === 'settle' || !cityAt(s, h))
			);
		}
		if (this.key === 'createSubrace' && this.a.parent) {
			const land = hexesOf(s, this.a.parent);
			return near(land.length ? land : [s.races[this.a.parent].home], s.settings.need.subrace, () => true);
		}
		if (this.key === 'createOrder' && race) return new Set([...hexesOf(s, race), s.races[race].home]);
		if (this.mode === 'to') {
			const army = this.a.army ? s.armies[this.a.army] : undefined;
			if (army && this.a.attack) {
				const foes = [
					...alive(s.armies).filter(
						(x) => x.state === 'ready' && x.id !== army.id && (x.race !== army.race || x.by !== this.lobby.me)
					),
					...alive(s.cities).filter((c) => c.level > 0 && c.race !== army.race)
				];
				return new Set(foes.map((x) => x.hex));
			}
		}
		return null;
	});
	async confirm(): Promise<boolean> {
		if (!this.action) return false;
		const r = await this.lobby.run({ do: 'act', action: this.action });
		if (!r.ok) return false;
		if (['shapeLand', 'shapeClimate', 'purifyLand', 'corruptLand'].includes(this.key!)) {
			// Painting goes on until the player chooses something else.
			this.hexes = [];
			this.a.story = '';
			this.a.name = '';
			this.a.reason = '';
			this.a.refers = '';
		} else this.stop();
		return true;
	}
}

function first(key: string): Record<string, any> {
	switch (key) {
		case 'shapeLand':
			return { what: 'terrain', terrain: 'forest', landmark: 'waterfall' };
		case 'shapeClimate':
			return { climate: 'rain' };
		case 'createRace':
			return { align: 0, style: '', pool: {} };
		case 'createSubrace':
			return { align: 0, style: '', pool: {} };
		case 'commandRace':
			return { task: 'city' };
		case 'commandCity':
			return { task: 'build', building: 'wall', bonus: 1, artifactKind: 'other', when: { on: 'always' } };
		case 'createOrder':
			return { kind: 'guild', religious: false };
		case 'commandOrder':
			return { task: 'other' };
		case 'createAvatar':
			return { form: 'mortal', calling: 'fighter', tier: 'heroic', align: 0, strengths: [], weaknesses: [] };
		case 'commandAvatar':
			return { task: 'move' };
		case 'advance':
			return { military: false, sea: false, terrain: '', field: '' };
		case 'event':
			return { task: 'other', dir: 1, good: true, bonus: 1, artifactKind: 'other', when: { on: 'always' } };
		case 'catastrophe':
			return { terrain: '', climate: '', hits: [] };
	}
	return {};
}

export const [getTool, setTool] = createContext<Tool>();
