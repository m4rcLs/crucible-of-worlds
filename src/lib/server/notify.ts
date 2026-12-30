import { and, eq, inArray } from 'drizzle-orm';
import * as webpush from 'web-push';
import {
	acting,
	activeSeat,
	struck,
	teller,
	together,
	type Game,
	type GameEvent,
	type Lang,
	type SeatId
} from '#lib/engine/index.ts';
import { sentence } from '#lib/content/chronicle.ts';
import { t as text } from '#lib/i18n.ts';
import { discordUser } from '#lib/shared.ts';
import { unseal } from './crypto.ts';
import { db, metaValue } from './db.ts';
import * as t from './schema.ts';

export const publicOrigin = () => process.env.ORIGIN ?? 'http://localhost:5173';

interface Keys {
	publicKey: string;
	privateKey: string;
}
let keys: Keys | undefined;
export function vapid(): Keys {
	return (keys ??= JSON.parse(metaValue('vapid', () => JSON.stringify(webpush.generateVAPIDKeys()))));
}

/** Browser push services. Nothing else is ever contacted for a subscription. */
const SERVICES = [
	/^fcm\.googleapis\.com$/,
	/(^|\.)push\.services\.mozilla\.com$/,
	/(^|\.)notify\.windows\.com$/,
	/(^|\.)push\.apple\.com$/
];
export function knownService(address: string): boolean {
	try {
		const u = new URL(address);
		return u.protocol === 'https:' && !u.port && SERVICES.some((s) => s.test(u.hostname));
	} catch {
		return false;
	}
}
export function discordAddress(address: string): string | null {
	try {
		const u = new URL(address);
		const ok = u.protocol === 'https:' && !u.port && ['discord.com', 'discordapp.com'].includes(u.hostname);
		return ok && /^\/api\/webhooks\/\d+\/[\w-]+$/.test(u.pathname) ? `https://discord.com${u.pathname}` : null;
	} catch {
		return null;
	}
}

type Notice = { seat: SeatId; kind: string; key: string; params: Record<string, any> };

/** Who needs to know what after a command. */
export function notices(before: Game, after: Game, events: GameEvent[]): Notice[] {
	const out: Notice[] = [];
	// At a table with paper everyone sees whose turn it is.
	if (after.paper) return out;
	const by = events[0]?.seat;
	const world = { world: after.name };
	const old = acting(before);
	const key = together(after) ? 'push_round' : 'push_turn';
	for (const seat of acting(after))
		if (before.round !== after.round || !old.includes(seat)) out.push({ seat, kind: 'turn', key, params: world });
	const next = teller(after)?.seat;
	if (next && next !== teller(before)?.seat)
		out.push({ seat: next, kind: 'turn', key: 'push_epilogue', params: world });
	for (const v of Object.values(after.votes)) {
		if (before.votes[v.id] || ['kind', 'terrain', 'climate', 'preset', 'landPreset', 'default'].includes(v.subject.k))
			continue;
		for (const s of v.eligible)
			if (v.ballots[s] === undefined) out.push({ seat: s, kind: 'vote', key: 'push_vote', params: world });
	}
	for (const p of Object.values(after.pending)) {
		if (!p.attack || before.pending[p.id]) continue;
		const hex = p.action.to;
		const hit = new Set<SeatId>();
		for (const m of Object.values(after.armies)) if (!m.gone && m.hex === hex) hit.add(m.by);
		for (const c of Object.values(after.cities)) if (!c.gone && c.hex === hex) hit.add(c.by);
		hit.delete(p.seat);
		for (const s of hit) out.push({ seat: s, kind: 'attack', key: 'push_attack', params: world });
	}
	const omen = after.director?.omen;
	if (omen && omen.mood < 0 && omen.hex !== before.director?.omen?.hex)
		for (const s of struck(after, omen).seats) out.push({ seat: s, kind: 'attack', key: 'push_omen', params: world });
	for (const b of Object.values(after.battles)) {
		const old = before.battles[b.id];
		if (old && old.phase === b.phase && old.field?.round === b.field?.round) continue;
		const who = b.phase === 'choice' ? [b.winner === 'a' ? b.att : b.def] : [b.att, b.def];
		for (const s of new Set(who)) out.push({ seat: s, kind: 'battle', key: 'push_battle', params: world });
	}
	return out
		.filter((n) => n.seat !== by || n.kind === 'turn')
		.filter((n) => n.seat !== by || events.some((e) => e.type === 'round'))
		.filter((n) => !after.seats[n.seat]?.npc);
}

/** Runs after a command is saved. Problems here never affect the game. */
export function announce(id: string, before: Game, after: Game, events: GameEvent[]) {
	setImmediate(() => {
		deliver(id, notices(before, after, events)).catch((e) => console.error('push', e?.message));
		discord(id, before, after, events).catch((e) => console.error('discord', e?.message));
	});
}

export async function deliver(id: string, list: Notice[]) {
	if (!list.length) return;
	const seats = [...new Set(list.map((n) => n.seat))];
	const subs = db
		.select({ sub: t.push, lang: t.seat.language })
		.from(t.push)
		.innerJoin(t.seat, eq(t.push.seat, t.seat.id))
		.where(inArray(t.push.seat, seats))
		.all();
	const { publicKey, privateKey } = vapid();
	const subject = publicOrigin().startsWith('https:') ? publicOrigin() : 'https://worlds.invalid';
	await Promise.all(
		subs.flatMap(({ sub, lang }) => {
			const wanted: string[] = JSON.parse(sub.events);
			const n = list.find((x) => x.seat === sub.seat && (wanted.includes(x.kind) || x.kind === 'end'));
			if (!n || !knownService(sub.endpoint)) return [];
			const payload = JSON.stringify({
				title: n.params.world,
				body: text(n.key, n.params, lang as Lang),
				url: `/l/${id}`,
				tag: `${id}-${n.kind}`
			});
			return webpush
				.sendNotification({ endpoint: sub.endpoint, keys: JSON.parse(sub.keys) }, payload, {
					vapidDetails: { subject, publicKey, privateKey },
					TTL: 86_400,
					timeout: 10_000
				})
				.catch((e: any) => {
					// The browser has withdrawn the subscription.
					if (e?.statusCode === 404 || e?.statusCode === 410)
						db.delete(t.push).where(eq(t.push.endpoint, sub.endpoint)).run();
				});
		})
	);
}

const KIND: Record<string, string> = {
	round: 'round',
	age: 'age',
	end: 'age',
	race: 'race',
	subrace: 'race',
	city: 'city',
	avatar: 'avatar',
	battle: 'battle',
	clash: 'battle',
	duel: 'battle',
	outcome: 'battle',
	catastrophe: 'catastrophe',
	omen: 'catastrophe',
	omenAverted: 'catastrophe',
	omenEnd: 'catastrophe',
	voteOpen: 'vote'
};

async function discord(id: string, before: Game, s: Game, events: GameEvent[]) {
	const hook = db.select().from(t.webhook).where(eq(t.webhook.lobby, id)).get();
	if (!hook) return;
	const wanted: string[] = JSON.parse(hook.events);
	const lines = events.filter((e) => wanted.includes(KIND[e.type]) && !e.data.quiet).map((e) => sentence(e, s, s.lang));
	const turn = wanted.includes('turn') && !s.paper;
	const next = turn ? notices(before, s, events).filter((n) => n.kind === 'turn') : [];
	if (together(s) && acting(s).length) {
		if (turn && events.some((e) => e.type === 'round')) lines.push(text('discord_msg_round', {}, s.lang));
	} else {
		const now = events.some((e) => e.type === 'endTurn' || e.type === 'round') ? activeSeat(s) : undefined;
		const seat = next[0]?.seat ?? now;
		if (turn && seat && !s.seats[seat].npc) lines.push(text('discord_msg_turn', { name: s.seats[seat].name }, s.lang));
	}
	await postDiscord(unseal(hook.address), s.name, lines, `${publicOrigin()}/l/${id}`, {
		users: next.map((n) => discordOf(n.seat)).filter((x) => x !== null),
		text: text(together(s) ? 'push_round' : 'push_turn', {}, s.lang)
	});
}
/** The Discord user a player wants to be mentioned as. */
export function discordOf(seat: SeatId): string | null {
	const sealed = db.select({ id: t.seat.discord }).from(t.seat).where(eq(t.seat.id, seat)).get()?.id;
	return sealed ? discordUser(unseal(sealed)) : null;
}
export async function postDiscord(
	address: string,
	world: string,
	lines: string[],
	url: string,
	ping?: { users: string[]; text: string }
): Promise<boolean> {
	const to = discordAddress(address);
	if (!to || !lines.length) return false;
	const users = [...new Set(ping?.users ?? [])];
	const r = await fetch(to, {
		method: 'POST',
		redirect: 'error',
		signal: AbortSignal.timeout(10_000),
		headers: { 'content-type': 'application/json' },
		// Pings only players who asked for it, whatever players put into names.
		body: JSON.stringify({
			...(users.length && { content: `${users.map((x) => `<@${x}>`).join(' ')} ${ping!.text}` }),
			allowed_mentions: { parse: [], ...(users.length && { users }) },
			embeds: [{ title: world.slice(0, 200), url, description: lines.join('\n').slice(0, 3900) }]
		})
	});
	return r.ok;
}
export const subscriptions = (seat: SeatId, endpoint: string) =>
	db
		.select()
		.from(t.push)
		.where(and(eq(t.push.seat, seat), eq(t.push.endpoint, endpoint)))
		.get();
