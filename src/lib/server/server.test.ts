import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { eq } from 'drizzle-orm';

const push = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('web-push', () => ({
	generateVAPIDKeys: () => ({ publicKey: 'pub', privateKey: 'priv' }),
	sendNotification: push.send
}));

const dir = mkdtempSync(join(tmpdir(), 'crucible-'));
process.env.DATA_DIR = dir;
process.env.ORIGIN = 'https://example.org';

type Shared = { __cowDb?: { sqlite: { close(): void } } };
/** A fresh start of the server on the same files. */
async function boot() {
	vi.resetModules();
	(globalThis as Shared).__cowDb?.sqlite.close();
	delete (globalThis as Shared).__cowDb;
	const [lobbies, data, schema, notify, jobs, crypto] = await Promise.all([
		import('./lobbies.ts'),
		import('./db.ts'),
		import('./schema.ts'),
		import('./notify.ts'),
		import('./jobs.ts'),
		import('./crypto.ts')
	]);
	return { lobbies, ...data, schema, notify, jobs, crypto };
}
let app = await boot();
const fetched = vi.fn();
beforeEach(() => {
	push.send.mockReset().mockResolvedValue({});
	fetched.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
	vi.stubGlobal('fetch', fetched);
});
afterAll(() => {
	(globalThis as Shared).__cowDb?.sqlite.close();
	rmSync(dir, { recursive: true, force: true });
});

const run = (id: string, seat: string | null, command: any, receipt?: string) => {
	const r = app.lobbies.run(id, seat, command, receipt);
	if (!r.ok) throw new Error(`${JSON.stringify(command)} → ${r.code}`);
	return r;
};
function world(power = 200) {
	const id = app.lobbies.create('Test', 'en');
	const seats = ['Ann', 'Ben'].map((name) => {
		const { seat, token } = app.lobbies.addSeat(id, 'en');
		run(id, seat, { do: 'join', name });
		return { seat, token };
	});
	const [a, b] = seats;
	run(id, a.seat, {
		do: 'setting',
		values: [
			['map.w', 16],
			['map.h', 12],
			['power.start', power],
			['ages.min.0', 1]
		]
	});
	run(id, a.seat, { do: 'gen', seed: 5, template: 'one' });
	while (state(id).phase !== 'playing') run(id, a.seat, { do: 'advance' });
	return { id, a, b };
}
const state = (id: string) => app.lobbies.get(id)!.state;
const turn = (id: string) => state(id).order[state(id).active];
const land = (id: string) => state(id).map!.terrain.findIndex((x) => x === 'grass');
const settle = () => new Promise((r) => setTimeout(r, 20));

describe('lobbies', () => {
	test('a restart in the middle of a game loses nothing', async () => {
		const { id, a } = world();
		for (let i = 0; i < 7; i++) {
			run(id, turn(id), { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [land(id)], size: 3 } });
			run(id, turn(id), { do: 'endTurn' });
		}
		const before = JSON.stringify(state(id));
		const log = app.lobbies.get(id)!.log.length;
		app = await boot();
		expect(JSON.stringify(state(id))).toBe(before);
		expect(app.lobbies.get(id)!.log.length).toBe(log);
		expect(app.lobbies.seatOf(id, a.token)).toBe(a.seat);
		run(id, turn(id), { do: 'endTurn' });
	});

	test('a repeated request has no second effect', () => {
		const { id } = world();
		const seat = turn(id);
		const act = { do: 'act', action: { do: 'shapeLand', terrain: 'desert', hexes: [land(id)], size: 3 } };
		run(id, seat, act, 'same');
		const { power } = state(id).seats[seat];
		run(id, seat, act, 'same');
		expect(state(id).seats[seat].power).toBe(power);
	});

	test('undo gives the same world as if nothing had happened, also after a restart', async () => {
		const { id } = world();
		const seat = turn(id);
		const before = structuredClone(state(id));
		run(id, seat, { do: 'act', action: { do: 'shapeLand', terrain: 'desert', hexes: [land(id)], size: 3 } });
		expect(state(id).map!.terrain).not.toEqual(before.map!.terrain);
		run(id, seat, { do: 'undo' });
		expect(state(id).map).toEqual(before.map);
		expect(state(id).seats[seat].power).toBe(before.seats[seat].power);
		app = await boot();
		expect(state(id).map).toEqual(before.map);
	});

	test('those who missed something get it, and get nothing twice', () => {
		const { id, a } = world();
		const at = app.lobbies.get(id)!.seq;
		const seat = turn(id);
		run(id, seat, { do: 'act', action: { do: 'shapeLand', terrain: 'swamp', hexes: [land(id)], size: 3 } });
		const got: any[] = [];
		const stop = app.lobbies.listen(id, a.seat, at, (m) => got.push(m));
		run(id, seat, { do: 'endTurn' });
		stop();
		const seqs = got.filter((m) => m.t === 'events').flatMap((m) => m.events.map((e: any) => e.seq));
		expect(seqs).toEqual([...new Set(seqs)]);
		expect(seqs[0]).toBe(at + 1);
		expect(seqs.at(-1)).toBe(app.lobbies.get(id)!.seq);
	});

	test('a removed name disappears from everything that is stored', async () => {
		const { id, a } = world();
		run(id, a.seat, { do: 'profile', name: 'Annabel' });
		for (let i = 0; i < 4; i++) run(id, turn(id), { do: 'endTurn' });
		run(id, a.seat, { do: 'forget' });
		const rows = app.db.select().from(app.schema.event).where(eq(app.schema.event.lobby, id)).all();
		const saved = app.db.select().from(app.schema.snapshot).where(eq(app.schema.snapshot.lobby, id)).all();
		expect(JSON.stringify([rows, saved, app.lobbies.view(id)])).not.toMatch(/"Ann"|\\"Ann\\"|Annabel/);
		expect(JSON.stringify(rows)).toContain('Ben');
		const now = JSON.stringify(state(id));
		app = await boot();
		expect(JSON.stringify(state(id))).toBe(now);
	});

	test('a new private link replaces the old one', () => {
		const { id, a } = world();
		const token = app.lobbies.renew(id, a.seat)!;
		expect(app.lobbies.seatOf(id, a.token)).toBeNull();
		expect(app.lobbies.seatOf(id, token)).toBe(a.seat);
		expect(JSON.stringify(app.db.select().from(app.schema.seat).all())).not.toContain(token);
	});
});

describe('automatic deletion', () => {
	const DAY = 86_400_000;
	const age = (id: string, days: number) =>
		app.db
			.update(app.schema.lobby)
			.set({ lastActivity: Date.now() - days * DAY })
			.where(eq(app.schema.lobby.id, id))
			.run();

	test('gives notice, then deletes, unless someone comes back', async () => {
		const quiet = world().id;
		const back = world().id;
		const fresh = world().id;
		for (const x of [quiet, back]) age(x, 340);
		const idle = app.lobbies.create('Never started', 'en');
		age(idle, 31);
		await app.jobs.retention();
		expect(app.lobbies.row(idle)).toBeUndefined();
		expect(app.lobbies.row(quiet)?.warnedAt).toBeTruthy();
		app.lobbies.visited(back);
		await app.jobs.retention(Date.now() + 31 * DAY);
		expect(app.lobbies.row(quiet)).toBeUndefined();
		expect(app.db.select().from(app.schema.event).where(eq(app.schema.event.lobby, quiet)).all()).toEqual([]);
		expect(app.lobbies.row(back)).toBeTruthy();
		expect(app.lobbies.row(fresh)).toBeTruthy();
	});
});

describe('messages', () => {
	const endpoint = 'https://updates.push.services.mozilla.com/wpush/v2/abc';
	const subscribe = (seat: string, events = ['turn']) =>
		app.db
			.insert(app.schema.push)
			.values({ endpoint, seat, keys: '{"p256dh":"x","auth":"y"}', events: JSON.stringify(events) })
			.run();

	test('the next player learns that it is their turn, the acting one does not', async () => {
		const { id, a, b } = world();
		await settle();
		push.send.mockClear();
		const now = turn(id);
		const next = now === a.seat ? b.seat : a.seat;
		subscribe(next);
		run(id, now, { do: 'endTurn' });
		await settle();
		expect(push.send).toHaveBeenCalledTimes(1);
		const [target, body] = push.send.mock.calls[0];
		expect(target.endpoint).toBe(endpoint);
		expect(JSON.parse(body)).toMatchObject({ title: 'Test', url: `/l/${id}` });
	});

	test('a subscription the browser has withdrawn is removed', async () => {
		const { id, a, b } = world();
		await settle();
		const next = turn(id) === a.seat ? b.seat : a.seat;
		subscribe(next);
		push.send.mockRejectedValue({ statusCode: 410 });
		run(id, turn(id), { do: 'endTurn' });
		await settle();
		expect(app.notify.subscriptions(next, endpoint)).toBeUndefined();
	});

	test('only real push services and Discord are ever contacted', () => {
		const { knownService, discordAddress } = app.notify;
		expect(knownService(endpoint)).toBe(true);
		for (const x of [
			'http://fcm.googleapis.com/x',
			'https://fcm.googleapis.com.evil.org/x',
			'https://evilpush.apple.com/x',
			'https://127.0.0.1/x',
			'https://fcm.googleapis.com:8080/x',
			'nonsense'
		])
			expect(knownService(x), x).toBe(false);
		expect(discordAddress('https://discordapp.com/api/webhooks/123/ab-c_D')).toBe(
			'https://discord.com/api/webhooks/123/ab-c_D'
		);
		for (const x of [
			'https://discord.com.evil.org/api/webhooks/1/a',
			'https://discord.com/api/webhooks/1/a/../../users',
			'http://discord.com/api/webhooks/1/a',
			'https://discord.com/api/users/1'
		])
			expect(discordAddress(x), x).toBeNull();
	});

	test('Discord gets the news without pings, and the address is not stored readable', async () => {
		const { id } = world();
		const address = 'https://discord.com/api/webhooks/123/secret-part';
		app.db
			.insert(app.schema.webhook)
			.values({ lobby: id, address: app.crypto.seal(address), events: '["turn","round"]' })
			.run();
		expect(JSON.stringify(app.db.select().from(app.schema.webhook).all())).not.toContain('secret-part');
		await settle();
		fetched.mockClear();
		run(id, turn(id), { do: 'endTurn' });
		await settle();
		expect(fetched).toHaveBeenCalledTimes(1);
		const [to, options] = fetched.mock.calls[0];
		expect(to).toBe(address);
		const sent = JSON.parse(options.body);
		expect(sent.allowed_mentions).toEqual({ parse: [] });
		expect(sent.embeds[0].url).toBe(`https://example.org/l/${id}`);
	});
});

test('a backup can be opened and holds the same worlds', async () => {
	const { id } = world();
	const file = await app.backup();
	const { default: Database } = await import('better-sqlite3');
	const copy = new Database(file, { readonly: true });
	expect(copy.pragma('integrity_check', { simple: true })).toBe('ok');
	const count = (x: { prepare(q: string): any }) =>
		x.prepare('select count(*) n from event where lobby = ?').get(id).n as number;
	expect(count(copy)).toBe(count(app.sqlite));
	expect(count(copy)).toBeGreaterThan(5);
	copy.close();
});
