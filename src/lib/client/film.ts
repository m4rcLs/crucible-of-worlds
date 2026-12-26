import { alive } from '#lib/engine/index.ts';
import { sentence } from '#lib/content/chronicle.ts';
import { ages, script, type Moment } from '#lib/content/film.ts';
import { locale, t } from '#lib/i18n.ts';
import { MapView } from '#lib/map/view.ts';
import { download } from './files.ts';
import { prefs } from './prefs.svelte.ts';

const TYPES = [
	['video/mp4;codecs=avc1.4D401F', 'mp4'],
	['video/mp4;codecs=avc1.42E01F', 'mp4'],
	['video/webm;codecs=vp9', 'webm'],
	['video/webm;codecs=vp8', 'webm'],
	['video/webm', 'webm']
] as const;
/** What this browser can record, if anything. */
export const recordable = () =>
	typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream
		? undefined
		: TYPES.find(([x]) => MediaRecorder.isTypeSupported(x));

const SERIF = '"Alegreya Variable", Georgia, serif';
const SANS = '"Alegreya Sans", system-ui, sans-serif';
const year = (m: Moment) => t('year_n', { n: m.year.toLocaleString(locale()) });

interface Job {
	name: string;
	past: Moment[];
	pictures: Record<string, string>;
	tall: boolean;
	signal: AbortSignal;
	progress: (part: number) => void;
}
/** A map of its own, outside of the page. */
function studio(job: Job, w: number, h: number) {
	const box = document.createElement('div');
	box.style.cssText = 'position:fixed;left:-99999px;top:0;width:640px;height:360px';
	box.setAttribute('aria-hidden', 'true');
	const [low, top] = [document.createElement('canvas'), document.createElement('canvas')];
	box.append(low, top);
	document.body.append(box);
	const view = new MapView(box, low, top);
	view.set({
		look: prefs.look,
		motion: 'still',
		layers: { ...prefs.layers },
		backdrop: 'rgb(74, 52, 34)',
		pictures: job.pictures
	});
	const margin = job.tall ? { side: 24, top: 210, low: 260 } : { side: 40, top: 76, low: 92 };
	return {
		async paint(m: Moment) {
			job.signal.throwIfAborted();
			view.set({ game: m.state });
			// A pause for the page, so that it stays usable.
			await new Promise((r) => setTimeout(r));
			return view.shot(w, h, margin);
		},
		close() {
			view.destroy();
			box.remove();
		}
	};
}
async function letters(text: string) {
	const need = [`700 40px ${SERIF}`, `600 40px ${SERIF}`, `500 24px ${SANS}`];
	await Promise.all(need.map((x) => document.fonts.load(x, text))).catch(() => {});
}
const blob = (c: HTMLCanvasElement, type: string, quality?: number) =>
	new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No image'))), type, quality));

function write(
	g: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	font: string,
	o: { align?: CanvasTextAlign; alpha?: number; width?: number; lines?: number } = {}
) {
	g.save();
	g.globalAlpha = o.alpha ?? 1;
	g.font = font;
	g.textAlign = o.align ?? 'center';
	g.textBaseline = 'middle';
	g.fillStyle = '#fff6e0';
	g.shadowColor = 'rgba(0,0,0,.85)';
	g.shadowBlur = 8;
	g.shadowOffsetY = 2;
	const size = Number(font.match(/(\d+)px/)![1]);
	const lines: string[] = [];
	let line = '';
	for (const word of text.split(' ')) {
		const next = line ? `${line} ${word}` : word;
		if (o.width && line && g.measureText(next).width > o.width) {
			lines.push(line);
			line = word;
		} else line = next;
	}
	lines.push(line);
	const most = o.lines ?? 2;
	if (lines.length > most) lines.splice(most, Infinity, lines.splice(most - 1, 1)[0] + ' …');
	const shown = lines.slice(0, most);
	shown.forEach((l, i) => g.fillText(l, x, y + (i - (shown.length - 1) / 2) * size * 1.2, o.width));
	g.restore();
}

/** Records the film and saves it. The canvas shows what is being recorded. */
export async function film(job: Job, canvas: HTMLCanvasElement, seconds: number) {
	const type = recordable();
	if (!type) throw new Error('No recorder');
	const [w, h] = job.tall ? [720, 1280] : [1280, 720];
	canvas.width = w;
	canvas.height = h;
	const g = canvas.getContext('2d', { alpha: false })!;
	const plan = script(job.past, seconds);
	const lines = plan.lines.map((l) => ({ ...l, text: sentence(l.event, l.state) }));
	await letters(job.name + lines.map((l) => l.text).join(''));

	// All maps are painted first. Recording runs in real time and must never wait for one.
	const room = studio(job, w, h);
	const shots: Blob[] = [];
	try {
		for (const x of plan.scenes) {
			shots.push(await blob(await room.paint(x.moment), 'image/jpeg', 0.93));
			job.progress((shots.length / plan.scenes.length) * 0.4);
		}
	} finally {
		room.close();
	}
	const ready = new Map<number, ImageBitmap>();
	const load = async (i: number) => {
		if (shots[i] && !ready.has(i)) ready.set(i, await createImageBitmap(shots[i]));
	};
	await Promise.all([load(0), load(1), load(2)]);

	const last = plan.scenes.at(-1)!.moment;
	const closing = [
		t('film_races', { n: alive(last.state.races).length }),
		t('ties_cities', { n: alive(last.state.cities).filter((c) => c.level > 0).length }),
		year(last)
	].join(' · ');
	const smooth = (x: number) => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x));
	const put = (i: number, alpha: number, time: number) => {
		const im = ready.get(i);
		if (!im) return;
		// Comes slowly closer during the whole film.
		const k = 1 + 0.05 * (time / seconds);
		g.globalAlpha = alpha;
		g.drawImage(im, (w - w * k) / 2, (h - h * k) / 2, w * k, h * k);
		g.globalAlpha = 1;
	};
	const draw = (time: number) => {
		let i = plan.scenes.findLastIndex((x) => x.from <= time);
		if (i < 0) i = 0;
		const { from, moment } = plan.scenes[i];
		const until = plan.scenes[i + 1]?.from ?? plan.end;
		const fade = i ? smooth((time - from) / Math.min(0.7, (until - from) * 0.6)) : 1;
		if (fade < 1) put(i - 1, 1, time);
		put(i, fade, time);
		for (const k of ready.keys())
			if (k < i - 1) {
				ready.get(k)!.close();
				ready.delete(k);
			}
		void load(i + 1);
		void load(i + 2);

		const title = 1 - smooth((time - 1.5) / 0.7);
		const close = smooth((time - plan.end) / 0.6);
		const dark = Math.max(title, close) * 0.62;
		if (dark > 0) {
			g.fillStyle = `rgba(20,12,5,${dark})`;
			g.fillRect(0, 0, w, h);
		}
		const mid = 1 - Math.max(title, close);
		if (mid > 0) {
			const head = `${t(`age_${moment.age}`)} · ${year(moment)}`;
			write(g, job.name, w / 2, job.tall ? 84 : 26, `700 ${job.tall ? 44 : 26}px ${SERIF}`, {
				alpha: mid,
				width: w - 60,
				lines: 1
			});
			write(g, head, w / 2, job.tall ? 142 : 55, `500 ${job.tall ? 28 : 19}px ${SANS}`, { alpha: mid });
			const l = lines.find((x) => time >= x.from && time < x.to);
			if (l) {
				const alpha = mid * Math.min(smooth((time - l.from) / 0.35), smooth((l.to - time) / 0.35));
				const size = job.tall ? 34 : 25;
				write(g, l.text, w / 2, job.tall ? h - 140 : h - 44, `600 ${size}px ${SERIF}`, {
					alpha,
					width: w - (job.tall ? 80 : 160),
					lines: job.tall ? 4 : 2
				});
			}
		}
		const large = job.tall ? 68 : 76;
		if (title > 0) {
			write(g, job.name, w / 2, h / 2 - 16, `700 ${large}px ${SERIF}`, { alpha: title, width: w - 80 });
			write(g, t('film_begin'), w / 2, h / 2 + large, `500 28px ${SANS}`, { alpha: title });
		}
		if (close > 0) {
			write(g, job.name, w / 2, h / 2 - 24, `700 ${large}px ${SERIF}`, { alpha: close, width: w - 80 });
			write(g, closing, w / 2, h / 2 + large, `500 28px ${SANS}`, { alpha: close, width: w - 80 });
		}
	};

	draw(0);
	const stream = canvas.captureStream(30);
	const recorder = new MediaRecorder(stream, { mimeType: type[0], videoBitsPerSecond: 6_000_000 });
	const parts: Blob[] = [];
	recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
	const over = new Promise<void>((ok, no) => {
		recorder.onstop = () => ok();
		recorder.onerror = () => no(new Error('Recorder'));
	});
	recorder.start(1000);
	try {
		await new Promise<void>((ok, no) => {
			let before = performance.now();
			let time = 0;
			const frame = (now: number) => {
				if (job.signal.aborted) return no(job.signal.reason);
				// A page in the background gets no frames. The film then waits instead of jumping.
				const gap = now - before;
				before = now;
				if (gap < 1000) time += gap / 1000;
				if (recorder.state === 'paused') recorder.resume();
				draw(Math.min(time, seconds));
				job.progress(0.4 + (time / seconds) * 0.6);
				if (time >= seconds) ok();
				else requestAnimationFrame(frame);
			};
			const hide = () => document.hidden && recorder.state === 'recording' && recorder.pause();
			document.addEventListener('visibilitychange', hide, { signal: job.signal });
			requestAnimationFrame(frame);
		});
		recorder.stop();
		await over;
	} finally {
		if (recorder.state !== 'inactive') recorder.stop();
		for (const x of stream.getTracks()) x.stop();
		for (const x of ready.values()) x.close();
	}
	download(`${job.name}.${type[1]}`, new Blob(parts, { type: type[0].split(';')[0] }));
}

/** One picture for the end of every age, as a substitute or for a wall. */
export async function pictures(job: Job) {
	const [w, h] = job.tall ? [1080, 1920] : [1920, 1080];
	await letters(job.name);
	const room = studio(job, w, h);
	try {
		const list = ages(job.past);
		for (const [i, m] of list.entries()) {
			const c = await room.paint(m);
			const g = c.getContext('2d')!;
			g.setTransform(1, 0, 0, 1, 0, 0);
			write(g, `${job.name} · ${t(`age_${m.age}`)} · ${year(m)}`, w / 2, 40, `700 34px ${SERIF}`, {
				width: w - 60,
				lines: 1
			});
			download(`${job.name} ${i + 1}.png`, await blob(c, 'image/png'));
			job.progress((i + 1) / list.length);
			// Browsers swallow downloads that follow each other too quickly.
			await new Promise((r) => setTimeout(r, 400));
		}
	} finally {
		room.close();
	}
}
