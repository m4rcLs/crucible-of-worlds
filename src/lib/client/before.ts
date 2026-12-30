import { formerNames, pack, type Legacy } from '#lib/content/before.ts';
import { reject } from '#lib/content/chronicle.ts';
import type { Game, GameEvent, Lang } from '#lib/engine/index.ts';
import { t } from '#lib/i18n.ts';
import type { LogEntry } from '#lib/shared.ts';
import { api } from './lobby.svelte.ts';
import { toast } from './toast.svelte.ts';

/** The server takes four megabytes. The oldest entries stay behind if a chronicle is longer than that. */
const MOST = 3_600_000;
const bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length;

async function send(to: string, old: Legacy, source?: string): Promise<boolean> {
	let body = { ...old, source };
	while (body.lines.length && bytes(body) > MOST)
		body = { ...body, lines: body.lines.slice(Math.ceil(body.lines.length / 5)) };
	const r = await api(`/api/l/${to}/past`, 'POST', body);
	if (!r.ok) toast(reject(r.code, r.params), true);
	return r.ok;
}

/** Lets a new world begin a thousand years after another world of this player. */
export async function continueWorld(to: string, lang: Lang, from: string): Promise<boolean> {
	try {
		const [old, history] = (await Promise.all(['state', 'history'].map((x) => api(`/api/l/${from}/${x}`)))) as [
			{ state: Game; log: LogEntry[] },
			{ events: GameEvent[] }
		];
		if (!old.state.map) return (toast(t('old_empty'), true), false);
		return await send(to, pack(old.state, old.log, lang, formerNames(history.events)), from);
	} catch (e: any) {
		toast(t(e.status === 403 || e.status === 404 ? 'old_closed' : e.status === 429 ? 'too_fast' : 'offline'), true);
		return false;
	}
}
/** The same with the JSON export of a world. */
export async function continueFile(to: string, lang: Lang, x: any): Promise<boolean> {
	let old: Legacy;
	try {
		old = pack({ ...x.state, map: x.map ?? x.state.map }, Array.isArray(x.chronicle) ? x.chronicle : [], lang);
	} catch {
		return (toast(t('x_file'), true), false);
	}
	try {
		return await send(to, old);
	} catch (e: any) {
		toast(t(e.status === 429 ? 'too_fast' : 'offline'), true);
		return false;
	}
}
