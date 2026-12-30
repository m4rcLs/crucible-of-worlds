import type { Game, WorldMap } from '#lib/engine/index.ts';
import { raceColor } from '#lib/colors.ts';
import { Aura, Life, type View, Weather } from './effects.ts';
import { Ground } from './ground.ts';
import { type Ctx, type Look, R, sheet, THEMES } from './ink.ts';
import { Layout } from './layout.ts';
import leather from '../../textures/leather.webp';
import { drawToken, medal, slot, stampToken, type Token, tokensOf } from './tokens.ts';

export interface Layers {
	climate: boolean;
	align: boolean;
	territory: boolean;
	shaped: boolean;
	labels: boolean;
	grid: boolean;
	tokens: boolean;
	pictures: boolean;
}
export const allLayers: Layers = {
	climate: true,
	align: true,
	territory: true,
	shaped: false,
	labels: true,
	grid: true,
	tokens: true,
	pictures: true
};
export type Motion = 'full' | 'reduced' | 'still';

export interface Marks {
	/** Symbols attract the pointer, for choosing things instead of land. */
	snap?: boolean;
	/** Names of peoples can be chosen as well. */
	names?: boolean;
	selected: number;
	/** Hexes that would change, or possible targets. */
	area: number[];
	ok: boolean;
	/** Where the chosen action can go. Everything else is dimmed. */
	targets: Set<number> | null;
	cursor: number;
	/** Where the announced event will strike. */
	omen?: { hexes: number[]; mood: number } | null;
}

interface Options {
	onPick?(hex: number, ev: PointerEvent | KeyboardEvent): void;
	/** The name or picture of a people on the map was chosen. The hex is the one it stands on. */
	onRace?(race: string, hex: number): void;
	onHover?(hex: number, x: number, y: number, race?: string): void;
	onView?(): void;
	/** While `pointing` is on: a place on the map, in its own measure. */
	onPoint?(x: number, y: number, tap: boolean): void;
	/** Fill the box instead of showing the whole map. */
	cover?: boolean;
}
/** On the map, pictures are tiny. Shrinking the large file again for every frame would be slow. */
function thumb(im: HTMLImageElement): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = c.height = Math.min(256, im.naturalWidth);
	const g = c.getContext('2d')!;
	g.imageSmoothingQuality = 'high';
	g.drawImage(im, 0, 0, c.width, c.height);
	return c;
}

const SERIF =
	'"Alegreya Variable", "Iowan Old Style", "Palatino Linotype", Palatino, "URW Palladio L", P052, Georgia, serif';

/** The map on screen: camera, input, animation and everything on top of the landscape. */
export class MapView {
	/** Pointing at places instead of choosing them or moving the map. */
	pointing = false;
	private box: HTMLElement;
	private low: HTMLCanvasElement;
	private top: HTMLCanvasElement;
	private g: Ctx;
	private o: Ctx;
	private opt: Options;
	private L!: Layout;
	private ground!: Ground;
	private weather!: Weather;
	private aura!: Aura;
	private life!: Life;
	private map: WorldMap | null = null;
	private game: Game | null = null;
	private tokens: Token[] = [];
	/** Pictures by creation, such as "avatar:v3". */
	private album = new Map<string, { src: string; small?: HTMLCanvasElement }>();
	private look: Look = 'clean';
	private layers: Layers = allLayers;
	private motion: Motion = 'full';
	private marks: Marks = { selected: -1, area: [], ok: true, targets: null, cursor: -1 };
	private w = 1;
	private h = 1;
	private dpr = 1;
	private cam = { x: 0, y: 0, scale: 1 };
	private minScale = 0.1;
	private clock = 4;
	private last = 0;
	private frame = 0;
	private slow = 0;
	private quality = 1;
	private dirty = true;
	private overlay = true;
	private touched = false;
	private seen = true;
	private edge: Path2D | null = null;
	/** Everything outside the possible targets. */
	private dim: { of: Set<number>; path: Path2D } | null = null;
	/** The table around the map, kept while the camera rests. */
	private around: { c: HTMLCanvasElement; g: Ctx; key: string } | null = null;
	/** Where the camera was for the last picture. */
	private rest = '';
	private backdrop = '';
	private night = false;
	private table: HTMLImageElement | null = null;
	private grain: CanvasPattern | null = null;
	private shade: HTMLCanvasElement | null = null;
	/** The scene before the last change. It fades out above the new one. */
	private ghost: { c: HTMLCanvasElement; x: number; y: number; w: number; h: number; path: Path2D; t: number } | null =
		null;
	/** Hexes that light up for a moment. */
	private glow: { path: Path2D; t: number; pick: boolean }[] = [];
	/** Symbols on their way: from another place, or new. */
	private moves = new Map<string, { x: number; y: number; born: boolean; t: number }>();
	private calm = matchMedia('(prefers-reduced-motion: reduce)');
	private pointers = new Map<number, { x: number; y: number }>();
	private moved = 0;
	private pinch = 0;
	private glide: { x: number; y: number; scale: number } | null = null;
	private off: (() => void)[] = [];
	private paths = new Map<string, { hexes: number[]; line: Path2D }>();
	/** Where the names of peoples stand, in world units. */
	private signs: { race: string; hex: number; box: [number, number, number, number] }[] = [];

	constructor(box: HTMLElement, low: HTMLCanvasElement, top: HTMLCanvasElement, opt: Options = {}) {
		this.box = box;
		this.low = low;
		this.top = top;
		this.g = low.getContext('2d', { alpha: false })!;
		// Black until something is drawn on it.
		low.style.visibility = 'hidden';
		this.o = top.getContext('2d')!;
		this.opt = opt;
		const on = <K extends keyof HTMLElementEventMap>(
			t: EventTarget,
			k: K | string,
			f: (e: any) => void,
			o?: AddEventListenerOptions
		) => {
			t.addEventListener(k, f, o);
			this.off.push(() => t.removeEventListener(k, f, o));
		};
		on(top, 'pointerdown', (e) => this.down(e));
		on(top, 'pointermove', (e) => this.move(e));
		on(top, 'pointerup', (e) => this.up(e, true));
		on(top, 'pointercancel', (e) => this.up(e, false));
		on(top, 'pointerleave', () => this.opt.onHover?.(-1, 0, 0));
		// Names are written again once their letters have arrived.
		on(document.fonts, 'loadingdone', () => (this.overlay = true));
		on(top, 'wheel', (e: WheelEvent) => this.wheel(e), { passive: false });
		const size = new ResizeObserver(() => this.resize());
		size.observe(box);
		const see = new IntersectionObserver((x) => (this.seen = x.at(-1)!.isIntersecting));
		see.observe(box);
		this.off.push(
			() => size.disconnect(),
			() => see.disconnect()
		);
		this.table = new Image();
		this.table.onload = () => {
			this.grain = this.g.createPattern(this.table!, 'repeat');
			this.dirty = true;
		};
		this.table.src = leather;
		this.resize();
		const loop = (now: number) => {
			this.frame = requestAnimationFrame(loop);
			this.tick(now);
		};
		this.frame = requestAnimationFrame(loop);
	}
	destroy() {
		cancelAnimationFrame(this.frame);
		this.off.forEach((f) => f());
	}

	set(p: {
		game?: Game | null;
		map?: WorldMap | null;
		look?: Look;
		layers?: Layers;
		motion?: Motion;
		marks?: Marks;
		backdrop?: string;
		/** Addresses of pictures by creation. */
		pictures?: Record<string, string>;
	}) {
		if (p.pictures) {
			const old = this.album;
			this.album = new Map(
				Object.entries(p.pictures).map(([k, src]) => {
					const known = old.get(k);
					if (known?.src === src) return [k, known];
					const entry: { src: string; small?: HTMLCanvasElement } = { src };
					const im = new Image();
					const keep = () => {
						entry.small ??= thumb(im);
						this.overlay = true;
					};
					im.src = src;
					// Unpacking a large picture beforehand keeps the map moving.
					if (im.complete && im.naturalWidth) keep();
					else im.decode().then(keep, () => {});
					return [k, entry];
				})
			);
			this.overlay = true;
		}
		if (p.look && p.look !== this.look) {
			this.look = p.look;
			this.ground?.setLook(p.look, this.layers.grid);
			this.life?.setLook(THEMES[p.look]);
			this.dirty = true;
		}
		if (p.layers) {
			this.layers = p.layers;
			this.ground?.setLook(this.look, p.layers.grid);
			this.dirty = this.overlay = true;
		}
		if (p.backdrop && p.backdrop !== this.backdrop) {
			this.backdrop = p.backdrop;
			const [r, g, b] = p.backdrop.match(/[\d.]+/g)?.map(Number) ?? [255, 255, 255];
			this.night = r + g + b < 300;
			this.dirty = true;
		}
		if (p.motion) {
			this.motion = p.motion;
			this.quality = 1;
			this.dirty = true;
		}
		if (p.marks) {
			if (this.lively && this.L && p.marks.selected >= 0 && p.marks.selected !== this.marks.selected)
				this.glow.push({ path: this.L.plain([p.marks.selected], R - 2), t: performance.now(), pick: true });
			this.marks = p.marks;
			this.overlay = true;
		}
		if (p.game !== undefined) {
			const same = !!this.game && !!p.game && this.L && p.game.map?.w === this.L.w && p.game.map?.h === this.L.h;
			const before = this.tokens;
			this.game = p.game;
			this.tokens = p.game ? tokensOf(p.game) : [];
			if (same) this.travel(before);
			this.overlay = true;
		}
		const map = p.map ?? (p.game ? p.game.map : undefined);
		if (map && map !== this.map) this.setMap(map);
	}
	/** Whether changes are shown as movement. */
	private get lively() {
		return this.motion !== 'still' && !this.calm.matches;
	}
	private travel(before: Token[]) {
		if (!this.lively) return;
		const old = new Map(before.map((k) => [k.t + k.id, k]));
		const fresh: [string, { x: number; y: number; born: boolean; t: number }][] = [];
		const t = performance.now();
		for (const k of this.tokens) {
			const was = old.get(k.t + k.id);
			if (was?.hex === k.hex) continue;
			const h = was?.hex ?? k.hex;
			fresh.push([k.t + k.id, { x: this.L.x[h], y: this.L.y[h], born: !was, t }]);
		}
		// Many at once mean another moment of history, not a move.
		if (fresh.length <= 12) for (const [k, v] of fresh) this.moves.set(k, v);
	}
	/** Keeps the old picture where land, climate or alignment change, so that it can fade out. */
	private keep(old: WorldMap, map: WorldMap) {
		if (!this.lively || !this.low.width) return;
		const hit: number[] = [];
		for (let i = 0; i < this.L.n; i++)
			if (old.terrain[i] !== map.terrain[i] || old.climate[i] !== map.climate[i] || old.align[i] !== map.align[i])
				hit.push(i);
		if (!hit.length) return;
		const c = document.createElement('canvas');
		c.width = this.low.width;
		c.height = this.low.height;
		c.getContext('2d')!.drawImage(this.low, 0, 0);
		const t = performance.now();
		const many = hit.length > this.L.n / 3;
		// Trees, waves and clouds reach a little into the neighbouring hexes.
		const path = many ? this.edge! : this.L.outline(hit.flatMap((h) => [h, ...this.L.near[h]]));
		this.ghost = { c, x: this.cam.x, y: this.cam.y, w: this.w / this.cam.scale, h: this.h / this.cam.scale, path, t };
		if (hit.length <= 40) this.glow.push({ path: this.L.border(hit, (i) => hit.includes(i), true), t, pick: false });
	}
	private setMap(map: WorldMap) {
		const old = this.map;
		this.map = map;
		if (!old || !this.L || this.L.w !== map.w || this.L.h !== map.h) {
			this.L = new Layout(map.w, map.h);
			const all = [...map.terrain.keys()];
			this.edge = this.L.outline(all);
			this.ground = new Ground(this.L, map, this.look, this.layers.grid);
			this.weather = new Weather(this.L);
			this.aura = new Aura(this.L);
			this.life = new Life(this.L, THEMES[this.look]);
			this.life.setMap(map);
			this.weather.setMap(map.climate, map.terrain);
			this.aura.setMap(map);
			this.paths.clear();
			this.moves.clear();
			this.glow = [];
			this.ghost = null;
			this.around = this.dim = null;
			this.cast();
			this.limits();
			this.fit(false);
			// The map comes to rest under the eye of the player.
			if (this.lively && !this.opt.cover) {
				const scale = this.cam.scale;
				const [x, y] = this.world(this.w / 2, this.h / 2);
				this.place(x, y, scale * 1.14);
				this.glide = { x, y, scale };
			}
		} else {
			this.keep(old, map);
			this.ground.setMap(map);
			this.life.setMap(map);
			if (old.climate !== map.climate || old.terrain !== map.terrain) this.weather.setMap(map.climate, map.terrain);
			if (old.align !== map.align) this.aura.setMap(map);
		}
		if (!old || old.owner !== map.owner || old.w !== map.w) this.territories();
		this.dirty = this.overlay = true;
	}
	/** The shadow of the map sheet on the table, painted once at low resolution. */
	private cast() {
		const m = 220;
		const k = Math.min(1, 900 / (Math.max(this.L.width, this.L.height) + m * 2));
		const [c, g] = sheet((this.L.width + m * 2) * k, (this.L.height + m * 2) * k, 1);
		const far = 9000;
		g.setTransform(k, 0, 0, k, (m - far) * k, m * k);
		for (const [blur, down, alpha] of [
			[120, 46, 0.5],
			[46, 18, 0.45],
			[12, 5, 0.5]
		]) {
			// Only the shadow lands on the canvas, the shape itself stays outside.
			g.shadowColor = `rgba(18,10,2,${alpha})`;
			g.shadowBlur = blur * k;
			g.shadowOffsetX = far * k;
			g.shadowOffsetY = down * k;
			g.fill(this.edge!);
		}
		this.shade = c;
	}
	private territories() {
		this.paths.clear();
		const by = new Map<string, number[]>();
		this.map!.owner.forEach((r, i) => r && (by.get(r) ?? by.set(r, []).get(r)!).push(i));
		for (const [r, hexes] of by) this.paths.set(r, { hexes, line: this.L.outline(hexes) });
	}

	/* Camera */
	private resize() {
		const b = this.box.getBoundingClientRect();
		if (!b.width || !b.height) return;
		const mid = this.L ? this.world(this.w / 2, this.h / 2) : null;
		this.w = b.width;
		this.h = b.height;
		this.dpr = Math.min(2, window.devicePixelRatio || 1);
		for (const c of [this.low, this.top]) {
			c.width = Math.round(this.w * this.dpr);
			c.height = Math.round(this.h * this.dpr);
		}
		if (this.L) {
			this.limits();
			if (!this.touched) this.fit(false);
			else if (mid) this.place(mid[0], mid[1], this.cam.scale);
		}
		this.dirty = this.overlay = true;
		// A new size empties the canvas. Drawn right away, nobody sees that.
		this.tick(performance.now());
	}
	private limits() {
		this.minScale = Math.min(0.6, Math.min(this.w / this.L.width, this.h / this.L.height) * 0.92);
	}
	private world(px: number, py: number): [number, number] {
		return [this.cam.x + px / this.cam.scale, this.cam.y + py / this.cam.scale];
	}
	/** Puts a world position into the middle of the screen. */
	private place(x: number, y: number, scale: number) {
		scale = Math.min(2.4, Math.max(this.minScale, scale));
		const w = this.w / scale;
		const h = this.h / scale;
		const keep = (v: number, size: number, all: number) => {
			const edge = Math.min(size * 0.45, 260 / scale);
			return size >= all + edge * 2 ? (all - size) / 2 : Math.min(all - size + edge, Math.max(-edge, v));
		};
		this.cam = { scale, x: keep(x - w / 2, w, this.L.width), y: keep(y - h / 2, h, this.L.height) };
		this.dirty = this.overlay = true;
		this.opt.onView?.();
	}
	/** Shows the whole map, or fills the box with it. */
	fit(smooth = true, cover = this.opt.cover) {
		if (!this.L) return;
		const [a, b] = [this.w / this.L.width, this.h / this.L.height];
		// On a narrow screen the whole map would be too small to read at the beginning.
		const least = !smooth && this.w < 700 ? Math.min(0.3, Math.max(a, b)) : 0;
		this.go(
			this.L.width / 2,
			this.L.height / 2,
			cover ? Math.max(a, b) * 1.12 : Math.max(Math.min(a, b) * 0.97, least),
			smooth
		);
	}
	private go(x: number, y: number, scale: number, smooth: boolean) {
		if (smooth && this.motion !== 'still' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
			this.glide = { x, y, scale };
		else {
			this.glide = null;
			this.place(x, y, scale);
		}
	}
	centre(hex: number, close = false) {
		if (!this.L || hex < 0 || hex >= this.L.n) return;
		this.touched = true;
		this.go(this.L.x[hex], this.L.y[hex], close ? Math.max(0.9, this.cam.scale) : Math.max(0.5, this.cam.scale), true);
	}
	/** Moves only as far as needed to keep a hex visible. */
	reveal(hex: number) {
		if (!this.L || hex < 0) return;
		const x = (this.L.x[hex] - this.cam.x) * this.cam.scale;
		const y = (this.L.y[hex] - this.cam.y) * this.cam.scale;
		if (x < 60 || y < 60 || x > this.w - 60 || y > this.h - 60) this.centre(hex);
	}
	zoom(f: number, px = this.w / 2, py = this.h / 2) {
		if (!this.L) return;
		this.touched = true;
		this.glide = null;
		const [x, y] = this.world(px, py);
		const scale = Math.min(2.4, Math.max(this.minScale, this.cam.scale * f));
		this.place(x - px / scale + this.w / scale / 2, y - py / scale + this.h / scale / 2, scale);
	}
	pan(dx: number, dy: number) {
		if (!this.L) return;
		this.touched = true;
		this.glide = null;
		const { scale, x, y } = this.cam;
		this.place(x + (this.w / 2 - dx) / scale, y + (this.h / 2 - dy) / scale, scale);
	}
	position(hex: number): [number, number] {
		return [(this.L.x[hex] - this.cam.x) * this.cam.scale, (this.L.y[hex] - this.cam.y) * this.cam.scale];
	}

	/** From the screen to the measure of the map, which is the same for everyone. */
	spot(px: number, py: number): [number, number] | null {
		return this.L ? this.world(px, py) : null;
	}
	onScreen(x: number, y: number): [number, number] {
		return [(x - this.cam.x) * this.cam.scale, (y - this.cam.y) * this.cam.scale];
	}
	hexOf(x: number, y: number): number {
		return this.L ? this.L.at(x, y) : -1;
	}

	/* Input */
	private local(e: PointerEvent | WheelEvent): [number, number] {
		const b = this.top.getBoundingClientRect();
		return [e.clientX - b.left, e.clientY - b.top];
	}
	private hexAt(e: PointerEvent): number {
		if (!this.L) return -1;
		const [px, py] = this.local(e);
		const hex = this.L.at(...this.world(px, py));
		if (!this.marks.snap || !this.layers.tokens || this.tokens.some((t) => t.hex === hex)) return hex;
		// Far away, symbols are larger than their hex. Pointing at the symbol then means its hex.
		let best = hex;
		let far = Math.max(16, this.size(this.cam.scale) * this.cam.scale * 24);
		for (const t of this.tokens) {
			const [x, y] = this.position(t.hex);
			const d = Math.hypot(x - px, y - py);
			if (d < far) [best, far] = [t.hex, d];
		}
		return best;
	}
	/** The people whose name lies under the pointer. While something is being placed, names are out of the way. */
	private raceAt(e: PointerEvent) {
		if (!this.L || !this.opt.onRace || !this.marks.names) return undefined;
		const [x, y] = this.world(...this.local(e));
		const room = (e.pointerType === 'mouse' ? 3 : 10) / this.cam.scale;
		return this.signs.find(({ box: b }) => x > b[0] - room && x < b[2] + room && y > b[1] - room && y < b[3] + room);
	}
	private down(e: PointerEvent) {
		this.top.setPointerCapture(e.pointerId);
		const [x, y] = this.local(e);
		this.pointers.set(e.pointerId, { x, y });
		if (this.pointers.size === 1) this.moved = 0;
		this.pinch = 0;
		if (this.pointing && this.L && this.pointers.size === 1) this.opt.onPoint?.(...this.world(x, y), true);
	}
	private move(e: PointerEvent) {
		const [x, y] = this.local(e);
		const p = this.pointers.get(e.pointerId);
		// Two fingers still move the map.
		if (this.pointing && this.L && this.pointers.size < 2) {
			if (p) [p.x, p.y] = [x, y];
			return this.opt.onPoint?.(...this.world(x, y), false);
		}
		if (!p) {
			const sign = this.raceAt(e);
			this.top.style.cursor = sign ? 'pointer' : '';
			this.opt.onHover?.(this.hexAt(e), x, y, sign?.race);
			return;
		}
		const dx = x - p.x;
		const dy = y - p.y;
		p.x = x;
		p.y = y;
		this.moved += Math.abs(dx) + Math.abs(dy);
		if (this.pointers.size === 1) {
			if (this.moved > (e.pointerType === 'mouse' ? 5 : 10)) this.pan(dx, dy);
			return;
		}
		const [a, b] = [...this.pointers.values()];
		const d = Math.hypot(a.x - b.x, a.y - b.y);
		if (this.pinch) this.zoom(d / this.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
		this.pan(dx / 2, dy / 2);
		this.pinch = d;
	}
	private up(e: PointerEvent, ok: boolean) {
		const had = this.pointers.delete(e.pointerId);
		if (this.pointing) return void (this.pinch = 0);
		if (ok && had && !this.pointers.size && this.moved <= (e.pointerType === 'mouse' ? 5 : 10) && e.button === 0) {
			const sign = this.raceAt(e);
			const h = this.hexAt(e);
			if (sign) this.opt.onRace?.(sign.race, sign.hex);
			else if (h >= 0) this.opt.onPick?.(h, e);
		}
		this.pinch = 0;
	}
	private wheel(e: WheelEvent) {
		e.preventDefault();
		const [x, y] = this.local(e);
		// Trackpads scroll with small steps and pinch with the control key.
		if (!e.ctrlKey && e.deltaMode === 0 && (Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) < 30))
			this.pan(-e.deltaX, -e.deltaY);
		else this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0016)), x, y);
	}

	/* Drawing */
	private tick(now: number) {
		if (!this.L || document.hidden || !this.seen) {
			this.last = now;
			return;
		}
		const wait = this.motion === 'reduced' ? 1 / 13 : 1 / 31;
		const d = (now - this.last) / 1000;
		if (d < wait && !this.dirty && !this.overlay && !this.glide) return;
		if (this.glide) {
			const t = this.glide;
			const cx = this.cam.x + this.w / this.cam.scale / 2;
			const cy = this.cam.y + this.h / this.cam.scale / 2;
			const f = 1 - Math.exp(-Math.min(d, 0.05) * 9);
			const scale = this.cam.scale * (t.scale / this.cam.scale) ** f;
			const near = Math.hypot(t.x - cx, t.y - cy) * scale < 1 && Math.abs(scale / t.scale - 1) < 0.004;
			this.place(near ? t.x : cx + (t.x - cx) * f, near ? t.y : cy + (t.y - cy) * f, near ? t.scale : scale);
			if (near) this.glide = null;
		}
		const moving = this.motion !== 'still';
		if (moving) this.clock += Math.min(d, 0.1);
		this.last = now;
		if (this.moves.size || this.glow.length) this.overlay = true;
		if (moving || this.dirty) {
			const t0 = performance.now();
			this.dirty = this.scene(this.g, this.view(), this.clock, 26);
			this.low.style.visibility = '';
			// Fewer particles when the device cannot keep up.
			const ms = performance.now() - t0;
			if (!this.dirty) {
				this.slow = this.slow * 0.95 + ms * 0.05;
				if (this.slow > 24 && this.quality > 0.25) {
					this.quality *= 0.75;
					this.slow = 12;
				}
			}
		}
		if (this.overlay) {
			this.overlay = false;
			this.o.setTransform(1, 0, 0, 1, 0, 0);
			this.o.clearRect(0, 0, this.top.width, this.top.height);
			const s = this.cam.scale * this.dpr;
			this.o.setTransform(s, 0, 0, s, -this.cam.x * s, -this.cam.y * s);
			this.above(this.o, this.view(), true);
		}
	}
	private view(): View {
		return {
			x: this.cam.x,
			y: this.cam.y,
			w: this.w / this.cam.scale,
			h: this.h / this.cam.scale,
			scale: this.cam.scale * this.dpr
		};
	}
	private scene(g: Ctx, v: View, t: number, budget: number): boolean {
		g.setTransform(v.scale, 0, 0, v.scale, -v.x * v.scale, -v.y * v.scale);
		g.lineCap = g.lineJoin = 'round';
		g.globalAlpha = 1;
		g.imageSmoothingEnabled = true;
		const t0 = performance.now();
		const left = () => Math.max(3, budget - (performance.now() - t0));
		let missing = this.ground.draw(g, v, budget);
		const density = Math.min(1, (v.scale / this.dpr) * 1.5) * this.quality * (this.motion === 'full' ? 1 : 0.5);
		this.life.draw(g, v, t, density);
		if (this.layers.align) missing = this.aura.draw(g, v, t, density, left()) || missing;
		this.life.drawIsles(g, v, t);
		if (this.layers.climate) missing = this.weather.draw(g, v, t, density, this.dpr, left()) || missing;
		if (this.ghost) {
			const { c, x, y, w, h, path, t } = this.ghost;
			const u = (performance.now() - t) / 900;
			if (u >= 1) this.ghost = null;
			else {
				g.save();
				g.clip(path);
				g.globalAlpha = (1 - u) ** 1.6;
				g.drawImage(c, x, y, w, h);
				g.restore();
			}
		}
		this.surround(g, v);
		return missing;
	}
	/** Painting the table takes long, so a resting camera uses the last one again. */
	private surround(g: Ctx, v: View) {
		const color = this.backdrop || THEMES[this.look].paper;
		const { width, height } = this.low;
		const key = [v.x, v.y, v.scale, width, height, color, this.look, this.night, !!this.grain].join();
		if (this.around?.key !== key) {
			this.beyond(g, v, color, true);
			// Only the second picture from the same place shows that the camera rests.
			if (this.rest === key) {
				const c = this.around?.c ?? document.createElement('canvas');
				const x = this.around?.g ?? c.getContext('2d')!;
				// This also empties it.
				[c.width, c.height] = [width, height];
				x.setTransform(v.scale, 0, 0, v.scale, -v.x * v.scale, -v.y * v.scale);
				x.lineCap = x.lineJoin = 'round';
				this.beyond(x, v, color, true);
				this.around = { c, g: x, key };
			}
			this.rest = key;
			return;
		}
		g.save();
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.drawImage(this.around.c, 0, 0);
		g.restore();
	}
	/** Everything beyond the edge of the world. */
	private beyond(g: Ctx, v: View, color: string, table = false) {
		if (!this.edge) return;
		const p = new Path2D();
		p.rect(v.x - 50, v.y - 50, v.w + 100, v.h + 100);
		p.addPath(this.edge);
		g.fillStyle = color;
		g.fill(p, 'evenodd');
		if (table) {
			if (this.grain) {
				// The leather moves with the map, but does not grow when zooming.
				const k = 1 / this.cam.scale;
				this.grain.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
				g.fillStyle = this.grain;
				g.globalAlpha = 0.6;
				g.fill(p, 'evenodd');
				g.globalAlpha = 1;
			}
			if (this.shade) {
				const m = 220;
				g.save();
				g.clip(p, 'evenodd');
				g.globalAlpha = this.night ? 1 : 0.62;
				g.drawImage(this.shade, -m, -m, this.L.width + m * 2, this.L.height + m * 2);
				g.restore();
			}
		}
		g.strokeStyle = THEMES[this.look].soft;
		g.lineWidth = 1.5;
		g.stroke(this.edge);
	}
	private above(g: Ctx, v: View, live: boolean) {
		const { L, layers, map, game: s, marks } = this;
		if (!map) return;
		const zoom = v.scale / (live ? this.dpr : 1);
		const line = (n: number) => n / zoom;
		g.lineCap = g.lineJoin = 'round';
		if (s && layers.shaped)
			for (const h of L.inside(v.x - R, v.y - R, v.x + v.w + R, v.y + v.h + R)) {
				const by = map.shaped[h];
				if (!by || !s.seats[by]) continue;
				g.fillStyle = s.seats[by].color;
				g.globalAlpha = 0.42;
				g.fill(L.plain([h]));
			}
		if (s && layers.territory)
			for (const [r, p] of this.paths) {
				const c = raceColor(s, r);
				g.save();
				g.clip(p.line);
				g.strokeStyle = g.fillStyle = c;
				g.globalAlpha = 0.09;
				g.fill(p.line);
				g.globalAlpha = 0.34;
				g.lineWidth = 15;
				g.stroke(p.line);
				g.globalAlpha = 0.95;
				g.lineWidth = Math.max(4.5, line(3));
				g.stroke(p.line);
				g.restore();
			}
		g.globalAlpha = 1;
		if (live && marks.targets) {
			if (this.dim?.of !== marks.targets) {
				const path = new Path2D(this.edge!);
				path.addPath(L.outline(marks.targets));
				this.dim = { of: marks.targets, path };
			}
			g.fillStyle = 'rgba(28,24,20,.42)';
			g.fill(this.dim.path, 'evenodd');
		}
		if (live && marks.omen?.hexes.length) {
			const p = L.outline(marks.omen.hexes);
			const color = marks.omen.mood < 0 ? '#a3241a' : marks.omen.mood > 0 ? '#1f6b3a' : '#7a5200';
			g.strokeStyle = 'rgba(255,246,224,.9)';
			g.lineWidth = Math.max(5, line(4.5));
			g.stroke(p);
			g.setLineDash([line(9), line(6)]);
			g.strokeStyle = color;
			g.lineWidth = Math.max(2.8, line(2.5));
			g.stroke(p);
			g.setLineDash([]);
		}
		if (live && marks.area.length) {
			const p = L.plain(marks.area, R - 1.5);
			g.fillStyle = marks.ok ? 'rgba(255,221,120,.42)' : 'rgba(200,60,45,.34)';
			g.fill(p);
			g.strokeStyle = marks.ok ? '#7a5200' : '#8d1f14';
			g.lineWidth = Math.max(2.4, line(2));
			g.stroke(p);
		}
		if (live) this.lights(g, line);
		if (s && layers.tokens) this.things(g, s, v, zoom, live);
		if (live) this.signs = [];
		if (layers.labels) this.labels(g, v, zoom, live);
		if (!live) return;
		const ring = (h: number, c: string, w: number, dash: number[]) => {
			if (h < 0 || h >= L.n) return;
			const p = L.plain([h], R - 2);
			g.setLineDash([]);
			g.strokeStyle = 'rgba(255,255,255,.95)';
			g.lineWidth = line(w + 2.5);
			g.stroke(p);
			g.setLineDash(dash.map((n) => line(n)));
			g.strokeStyle = c;
			g.lineWidth = line(w);
			g.stroke(p);
			g.setLineDash([]);
		};
		ring(marks.selected, '#1d1a17', 2.6, []);
		if (marks.cursor !== marks.selected) ring(marks.cursor, '#0b57c2', 3, [7, 5]);
	}
	private lights(g: Ctx, line: (n: number) => number) {
		const now = performance.now();
		this.glow = this.glow.filter((x) => now - x.t < (x.pick ? 480 : 1500));
		for (const { path, t, pick } of this.glow) {
			const u = (now - t) / (pick ? 480 : 1500);
			g.globalAlpha = (1 - u) ** 1.5;
			g.strokeStyle = 'rgba(255,214,110,.5)';
			g.lineWidth = line(pick ? 6 + u * 26 : 7 + u * 16);
			g.stroke(path);
			g.strokeStyle = '#fff3c9';
			g.lineWidth = line(pick ? 3 : 3.5);
			g.stroke(path);
		}
		g.globalAlpha = 1;
	}
	/** The picture of a creation, once it has arrived. */
	private pictureOf(key: string): HTMLCanvasElement | undefined {
		return this.layers.pictures ? this.album.get(key)?.small : undefined;
	}
	private size(zoom: number) {
		// Symbols shrink more slowly than the map, so that they stay readable.
		return Math.min(1.15, Math.max(zoom, 0.52 + zoom * 0.35)) / zoom;
	}
	private things(g: Ctx, s: Game, v: View, zoom: number, live: boolean) {
		const { L } = this;
		const k = this.size(zoom);
		const seen = (h: number) =>
			L.x[h] > v.x - 60 && L.x[h] < v.x + v.w + 60 && L.y[h] > v.y - 60 && L.y[h] < v.y + v.h + 60;
		const now = performance.now();
		const n = new Map<string, number>();
		for (const p of Object.values(s.pending)) {
			const army = p.action.army ? s.armies[p.action.army] : undefined;
			const to = (p.action.to ?? p.action.hexes?.[0] ?? p.action.hex) as number | undefined;
			if (to === undefined || to >= L.n) continue;
			const c = s.seats[p.seat]?.color ?? '#555';
			if (army && army.hex !== to) {
				const [x0, y0, x1, y1] = [L.x[army.hex], L.y[army.hex], L.x[to], L.y[to]];
				const a = Math.atan2(y1 - y0, x1 - x0);
				const e = [x1 - Math.cos(a) * 30, y1 - Math.sin(a) * 30];
				const draw = (w: number, col: string) => {
					g.strokeStyle = g.fillStyle = col;
					g.lineWidth = w * k;
					g.setLineDash([12 * k, 9 * k]);
					g.beginPath();
					g.moveTo(x0, y0);
					g.lineTo(e[0], e[1]);
					g.stroke();
					g.setLineDash([]);
					g.beginPath();
					g.moveTo(e[0] + Math.cos(a) * 14 * k, e[1] + Math.sin(a) * 14 * k);
					g.lineTo(e[0] + Math.cos(a + 2.3) * 13 * k, e[1] + Math.sin(a + 2.3) * 13 * k);
					g.lineTo(e[0] + Math.cos(a - 2.3) * 13 * k, e[1] + Math.sin(a - 2.3) * 13 * k);
					g.closePath();
					g.fill();
				};
				draw(8, 'rgba(255,255,255,.85)');
				draw(4.5, p.attack ? '#a51d12' : c);
			}
			if (seen(to))
				this.badge(g, L.x[to], L.y[to] - 30, String(Math.max(0, p.due - s.round) || '!'), p.attack ? '#a51d12' : c, k);
		}
		for (const t of this.tokens) {
			if (!seen(t.hex)) continue;
			if (zoom < 0.22 && t.t !== 'city' && t.t !== 'avatar') continue;
			const key = t.hex + t.t;
			const i = n.get(key) ?? 0;
			n.set(key, i + 1);
			const [dx, dy] = slot(t, Math.min(i, 3));
			// Avatars always show theirs, the others only when there is room.
			const im = t.t === 'avatar' || zoom > 0.7 ? this.pictureOf(`${t.t}:${t.id}`) : undefined;
			let [x, y, size] = [L.x[t.hex], L.y[t.hex], 1];
			const m = live ? this.moves.get(t.t + t.id) : undefined;
			if (m) {
				const u = (now - m.t) / (m.born ? 520 : 900);
				if (u >= 1) this.moves.delete(t.t + t.id);
				else if (m.born) {
					// Dropped onto the map: large and high at first, then a small bounce.
					const b = 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
					size = Math.max(0.01, b);
					y -= (1 - u) ** 2 * 34;
				} else {
					const p = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
					x = m.x + (x - m.x) * p;
					y = m.y + (y - m.y) * p - Math.sin(Math.PI * p) * 16;
					size = 1 + Math.sin(Math.PI * p) * 0.16;
				}
			}
			const s = k * (t.t === 'city' ? 1.05 : 0.86);
			// Images to keep are drawn as sharp as possible.
			if (live && !im) stampToken(g, t, x + dx, y + dy, s, v.scale, size);
			else drawToken(g, t, x + dx, y + dy, s * size, im);
		}
		for (const b of Object.values(s.battles))
			if (seen(b.hex)) this.badge(g, L.x[b.hex], L.y[b.hex] - 30, '⚔', '#a51d12', k * 1.25);
	}
	private badge(g: Ctx, x: number, y: number, text: string, c: string, k: number) {
		g.beginPath();
		g.arc(x, y, 11 * k, 0, Math.PI * 2);
		g.fillStyle = c;
		g.fill();
		g.lineWidth = 2 * k;
		g.strokeStyle = '#fff';
		g.stroke();
		g.fillStyle = '#fff';
		g.font = `700 ${13 * k}px system-ui, sans-serif`;
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.fillText(text, x, y + 0.8 * k);
	}
	private labels(g: Ctx, v: View, zoom: number, live: boolean) {
		const { L, map, game: s } = this;
		const placed: [number, number, number, number][] = [];
		const write = (
			text: string,
			x: number,
			y: number,
			px: number,
			opt: { italic?: boolean; space?: number; color?: string; weight?: number } = {}
		): [number, number, number, number] | undefined => {
			if (!text || x < v.x - 200 || x > v.x + v.w + 200 || y < v.y - 40 || y > v.y + v.h + 40) return;
			const size = px / zoom;
			g.font = `${opt.italic ? 'italic ' : ''}${opt.weight ?? 600} ${size}px ${SERIF}`;
			g.letterSpacing = `${(opt.space ?? 0) / zoom}px`;
			const w = g.measureText(text).width;
			const box: [number, number, number, number] = [x - w / 2, y - size * 0.6, x + w / 2, y + size * 0.6];
			if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return;
			placed.push(box);
			g.textAlign = 'center';
			g.textBaseline = 'middle';
			g.lineWidth = 4 / zoom;
			g.strokeStyle = 'rgba(255,253,246,.92)';
			g.strokeText(text, x, y);
			g.fillStyle = opt.color ?? '#241f1a';
			g.fillText(text, x, y);
			g.letterSpacing = '0px';
			return box;
		};
		const middle = (hexes: number[]): [number, number] => {
			const x = hexes.reduce((n, h) => n + L.x[h], 0) / hexes.length;
			const y = hexes.reduce((n, h) => n + L.y[h], 0) / hexes.length;
			// The hex closest to the average, so that the label lies inside.
			const h = hexes.reduce((a, b) =>
				Math.hypot(L.x[a] - x, L.y[a] - y) < Math.hypot(L.x[b] - x, L.y[b] - y) ? a : b
			);
			return [L.x[h], L.y[h]];
		};
		const k = this.size(zoom);
		if (s && this.layers.tokens) {
			for (const t of this.tokens)
				if (t.t === 'city' && zoom > 0.2)
					write(t.name, L.x[t.hex], L.y[t.hex] + 25 * k + 3, zoom > 0.6 ? 14 : 12.5, { weight: 700 });
			if (zoom > 0.75)
				for (const t of this.tokens)
					if (t.t === 'avatar' || t.t === 'place') {
						const [dx, dy] = slot(t, 0);
						write(t.name, L.x[t.hex] + dx, L.y[t.hex] + dy + (t.t === 'avatar' ? -20 : 19) * k, 12, { italic: true });
					}
		}
		for (const p of Object.values(map!.places)) {
			if (!p.region && s && this.layers.tokens) continue;
			const wet = p.hexes.every((h) => ['sea', 'coast', 'lake', 'reef'].includes(map!.terrain[h]));
			const [x, y] = middle(p.hexes);
			write(p.name, x, y, Math.min(24, 12.5 + Math.sqrt(p.hexes.length) * 1.5), {
				italic: true,
				space: 2,
				color: wet ? '#1f4e6b' : '#3b3227'
			});
		}
		if (s && this.layers.territory)
			for (const [r, p] of this.paths) {
				const race = s.races[r];
				if (!race || race.gone || (zoom < 0.3 && p.hexes.length < 5)) continue;
				const [x, y] = middle(p.hexes);
				// Makes room for the picture of a city in the same place.
				const up = this.tokens.some(
					(c) => c.t === 'city' && L.x[c.hex] === x && L.y[c.hex] === y && zoom > 0.7 && this.pictureOf(`city:${c.id}`)
				)
					? 34 + 22 * k
					: 34;
				const sign = write(race.name.toUpperCase(), x, y - up, Math.min(22, 11 + Math.sqrt(p.hexes.length) * 1.4), {
					space: 2.5,
					color: raceColor(s, r),
					weight: 700
				});
				const im = zoom > 0.45 ? this.pictureOf(`race:${r}`) : undefined;
				const at = y - up - 27 * k;
				// What stands on the map matters more than the picture of a people.
				const free = !this.tokens.some((c) => {
					const [dx, dy] = slot(c, 0);
					return Math.hypot(L.x[c.hex] + dx - x, L.y[c.hex] + dy - at) < 28 * k;
				});
				if (im && free) medal(g, im, x, at, 16 * k, raceColor(s, r));
				if (live && sign) {
					const hex = p.hexes.find((h) => L.x[h] === x && L.y[h] === y)!;
					this.signs.push({ race: r, hex, box: sign });
					if (im && free) this.signs.push({ race: r, hex, box: [x - 18 * k, at - 18 * k, x + 18 * k, at + 18 * k] });
				}
			}
		if (zoom > 0.35)
			for (const r of Object.values(map!.rivers)) {
				if (!r.name) continue;
				const h = r.hexes[Math.floor(r.hexes.length / 2)];
				write(r.name, L.x[h], L.y[h] + 12, 12, { italic: true, color: '#1f4e6b' });
			}
	}

	/** The whole map lying on the table, as large as fits between the margins. For films. */
	async shot(w: number, h: number, margin: { side: number; top: number; low: number }): Promise<HTMLCanvasElement> {
		if (!this.L) throw new Error('No map');
		if (this.table && !this.grain) await this.table.decode().catch(() => {});
		const [c, g] = sheet(w, h, 1);
		const room = [w - margin.side * 2, h - margin.top - margin.low];
		const scale = Math.min(room[0] / this.L.width, room[1] / this.L.height);
		const v: View = {
			x: -(margin.side + (room[0] - this.L.width * scale) / 2) / scale,
			y: -(margin.top + (room[1] - this.L.height * scale) / 2) / scale,
			w: w / scale,
			h: h / scale,
			scale
		};
		g.setTransform(scale, 0, 0, scale, -v.x * scale, -v.y * scale);
		const cam = this.cam;
		// The leather of the table is drawn in relation to the camera.
		this.cam = { x: v.x, y: v.y, scale };
		this.country(g, v);
		this.beyond(g, v, this.backdrop || '#3a2a1c', true);
		this.cam = cam;
		this.above(g, v, false);
		return c;
	}
	private country(g: Ctx, v: View) {
		this.ground.paint(g, v.x, v.y, v.w, v.h);
		this.life.draw(g, v, 4, 1);
		if (this.layers.align) this.aura.draw(g, v, 4, 1, Infinity);
		this.life.drawIsles(g, v, 4);
		if (this.layers.climate) this.weather.draw(g, v, 4, 1, 1, Infinity);
	}
	/** The whole map as an image. */
	async picture(labels: boolean, scale = 1): Promise<Blob> {
		if (!this.L) throw new Error('No map');
		if (labels) {
			// The picture must not be painted before the letters are there.
			const names = JSON.stringify([this.map?.places, this.map?.rivers, this.game?.races, this.tokens]);
			const styles = ['600', '700', 'italic 600'];
			await Promise.all(styles.map((x) => document.fonts.load(`${x} 16px ${SERIF}`, names))).catch(() => {});
		}
		const [c, g] = sheet(this.L.width, this.L.height, scale);
		const v: View = { x: 0, y: 0, w: this.L.width, h: this.L.height, scale };
		this.country(g, v);
		this.beyond(g, v, THEMES[this.look].paper);
		const old = this.layers;
		this.layers = { ...old, labels };
		this.above(g, v, false);
		this.layers = old;
		return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No image'))), 'image/png'));
	}
}
