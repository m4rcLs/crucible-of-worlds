import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import Database from 'better-sqlite3';
import { discordUser, PHOTO_SIZE, PICTURE_SIZE } from '#lib/shared.ts';

const push = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('web-push', () => ({
	generateVAPIDKeys: () => ({ publicKey: 'pub', privateKey: 'priv' }),
	sendNotification: push.send
}));

const dir = mkdtempSync(join(tmpdir(), 'crucible-'));
process.env.DATA_DIR = dir;
process.env.ORIGIN = 'https://example.org';
process.env.NPC_PACE = '0';

type Shared = { __cowDb?: { sqlite: { close(): void } } };
/** A fresh start of the server on the same files. */
async function boot() {
	vi.resetModules();
	(globalThis as Shared).__cowDb?.sqlite.close();
	delete (globalThis as Shared).__cowDb;
	const [lobbies, data, schema, notify, jobs, crypto, statistics, pictures, npc, past, access] = await Promise.all([
		import('./lobbies.ts'),
		import('./db.ts'),
		import('./schema.ts'),
		import('./notify.ts'),
		import('./jobs.ts'),
		import('./crypto.ts'),
		import('./statistics.ts'),
		import('./pictures.ts'),
		import('./npc.ts'),
		import('./past.ts'),
		import('./access.ts')
	]);
	return { lobbies, ...data, schema, notify, jobs, crypto, statistics, pictures, npc, past, access };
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
function world(power = 200, more: [string, unknown][] = []) {
	const id = app.lobbies.create('Test', 'en');
	const seats = ['Ann', 'Ben'].map((name) => {
		const { seat, token } = app.lobbies.addSeat(id, 'en');
		run(id, seat, { do: 'join', name });
		return { seat, token };
	});
	const [a, b] = seats;
	run(id, a.seat, {
		do: 'setting',
		values: [['map.w', 16], ['map.h', 12], ['power.start', power], ['ages.min.0', 1], ...more]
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
		expect(JSON.stringify([rows, saved, app.lobbies.view(id, null)])).not.toMatch(/"Ann"|\\"Ann\\"|Annabel/);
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

describe('pictures', () => {
	const file = new Uint8Array(
		Buffer.from('UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoIAAgAA4BaJbACdLoAA5gA/teV/Qo2UTXj/4IMADy9MPLljAAAAA==', 'base64')
	);
	const race = (id: string, seat: string, name = 'Ilvanora') => {
		run(id, seat, { do: 'act', action: { do: 'createRace', kind: 'elf', name, hex: land(id) } });
		return Object.keys(app.lobbies.get(id)!.state.races).at(-1)!;
	};
	test('need the notice, belong to the creator and go with the world', () => {
		const { id, a, b } = world();
		const p = app.pictures;
		const first = turn(id);
		const key = `race:${race(id, first)}`;
		expect(p.put(id, first, key, file)).toBe('notice');
		p.agree(first);
		expect(p.put(id, first, key, new Uint8Array(PICTURE_SIZE + 1))).toBe('size');
		expect(p.put(id, first, key, new Uint8Array(30))).toBe('file');
		expect(p.put(id, first, key, file)).toBeNull();
		expect(app.lobbies.view(id, null).pictures).toMatchObject({
			on: true,
			agreed: false,
			list: { [key]: expect.any(String) }
		});
		expect(p.may(app.lobbies.get(id)!.state, a.seat, key)).toBe(true);
		expect(p.may(app.lobbies.get(id)!.state, first === b.seat ? 'nobody' : b.seat, key)).toBe(false);
		expect(p.may(app.lobbies.get(id)!.state, a.seat, 'army:m1')).toBe(false);
		p.allow(id, false);
		expect(p.put(id, first, key, file)).toBe('off');
		process.env.PICTURES = 'off';
		expect(p.read(id, key)).toBeUndefined();
		expect(p.pictures(id, first).list).toEqual({});
		delete process.env.PICTURES;
		expect(p.read(id, key)?.mime).toBe('image/webp');
		app.lobbies.remove(id);
		expect(p.read(id, key)).toBeUndefined();
	});
	test('do not pass to the next creation when something is taken back', () => {
		const { id } = world();
		const seat = turn(id);
		const key = `race:${race(id, seat)}`;
		app.pictures.agree(seat);
		expect(app.pictures.put(id, seat, key, file)).toBeNull();
		run(id, seat, { do: 'undo' });
		expect(app.pictures.read(id, key)).toBeUndefined();
	});
	test('go when a player wants to be forgotten', () => {
		const { id } = world();
		const seat = turn(id);
		const key = `race:${race(id, seat)}`;
		app.pictures.agree(seat);
		app.pictures.put(id, seat, key, file);
		run(id, seat, { do: 'forget' });
		expect(app.pictures.read(id, key)).toBeUndefined();
	});
	const uploaded = () => {
		const { id } = world();
		const seat = turn(id);
		const key = `race:${race(id, seat)}`;
		app.pictures.agree(seat);
		expect(app.pictures.put(id, seat, key, file)).toBeNull();
		return { id, seat, key, path: join(dir, 'pictures', app.pictures.pictures(id, seat).list[key]) };
	};
	const DAY = 86_400_000;
	test('are stored once, however many worlds use them, and not in the database', () => {
		const [one, two] = [uploaded(), uploaded()];
		expect(one.path).toBe(two.path);
		expect(new Uint8Array(readFileSync(one.path))).toEqual(file);
		app.pictures.drop(one.id, one.key);
		app.pictures.sweep(Date.now() + 99 * DAY);
		expect(app.pictures.read(two.id, two.key)?.body.length).toBe(file.length);
	});
	test('stay as long as a backup may need them, and then go for good', () => {
		app.db.delete(app.schema.picture).run();
		const { id, key, path } = uploaded();
		const start = Date.now();
		app.pictures.sweep(start + 20 * DAY);
		app.pictures.drop(id, key);
		app.pictures.sweep(start + 33 * DAY);
		expect(existsSync(path)).toBe(true);
		app.pictures.sweep(start + 34 * DAY);
		expect(existsSync(path)).toBe(false);
	});
	test('a lost file is a missing picture, not an error', () => {
		const { id, key, path } = uploaded();
		rmSync(path);
		expect(app.pictures.read(id, key)).toBeUndefined();
	});
	test('stop at 15 MB for each world, and when the disk is nearly full', () => {
		const { id, seat, key } = uploaded();
		const p = app.pictures;
		app.db
			.insert(app.schema.picture)
			.values({ lobby: id, key: 'race:zz', hash: 'x', mime: 'image/webp', seat, size: 15_000_000 - file.length, at: 0 })
			.run();
		// Changing a picture does not count it twice.
		expect(p.put(id, seat, key, file)).toBeNull();
		app.db.update(app.schema.picture).set({ size: 15_000_000 }).where(eq(app.schema.picture.key, 'race:zz')).run();
		expect(p.put(id, seat, key, file)).toBe('full');
		p.drop(id, 'race:zz');
		process.env.MIN_FREE_MB = '1e12';
		expect(p.put(id, seat, key, file)).toBe('disk');
		delete process.env.MIN_FREE_MB;
		expect(p.put(id, seat, key, file)).toBeNull();
	});
	test('move out of the database of an earlier version without a loss', async () => {
		const old = mkdtempSync(join(tmpdir(), 'crucible-old-'));
		// The migrations as they were before pictures became files.
		cpSync('drizzle', join(old, 'drizzle'), { recursive: true });
		const list = join(old, 'drizzle/meta/_journal.json');
		const journal = JSON.parse(readFileSync(list, 'utf8'));
		journal.entries = journal.entries.slice(0, 7);
		writeFileSync(list, JSON.stringify(journal));
		const { migrate } = await import('drizzle-orm/better-sqlite3/migrator');
		const { drizzle } = await import('drizzle-orm/better-sqlite3');
		const raw = new Database(join(old, 'worlds.sqlite'));
		migrate(drizzle(raw), { migrationsFolder: join(old, 'drizzle') });
		raw
			.prepare(
				"insert into lobby (id, code, name, engine_version, created_at, last_activity) values ('w', 'ABC', 'Old', 1, 0, 0)"
			)
			.run();
		const add = raw.prepare("insert into picture values ('w', ?, ?, 'image/webp', 's', ?, 5)");
		const big = Buffer.alloc(300_000, 7);
		add.run('race:r1', 'aaaa', Buffer.from(file));
		add.run('race:r2', 'bbbb', big);
		raw.close();
		process.env.DATA_DIR = old;
		try {
			app = await boot();
			expect(app.pictures.read('w', 'race:r1')).toMatchObject({ mime: 'image/webp', size: file.length, at: 5 });
			expect(app.pictures.read('w', 'race:r2')!.body.equals(big)).toBe(true);
			expect(app.sqlite.pragma('freelist_count', { simple: true })).toBe(0);
			app = await boot();
			expect(app.pictures.read('w', 'race:r2')!.body.length).toBe(big.length);
		} finally {
			process.env.DATA_DIR = dir;
			app = await boot();
			rmSync(old, { recursive: true });
		}
	});
});

describe('while away', () => {
	test('the server remembers what a player has seen', () => {
		const { id, a } = world();
		expect(app.lobbies.view(id, a.seat).seen).toBeNull();
		const stop = app.lobbies.listen(id, a.seat, 0, () => {});
		const seq = app.lobbies.get(id)!.seq;
		expect(app.lobbies.view(id, a.seat).seen?.seq).toBe(seq);
		run(id, turn(id), { do: 'endTurn' });
		stop();
		expect(app.lobbies.view(id, a.seat).seen?.seq).toBe(app.lobbies.get(id)!.seq);
		run(id, turn(id), { do: 'endTurn' });
		expect(app.lobbies.view(id, a.seat).seen!.seq).toBeLessThan(app.lobbies.get(id)!.seq);
		expect(app.lobbies.view(id, null).seen).toBeNull();
	});
	test('nobody who is connected counts as away, however long the evening', () => {
		const { id, a } = world();
		const stop = app.lobbies.listen(id, a.seat, 0, () => {});
		const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 7_200_000);
		run(id, turn(id), { do: 'endTurn' });
		expect(app.lobbies.view(id, a.seat).seen).toEqual({ seq: app.lobbies.get(id)!.seq, at: Date.now() });
		clock.mockRestore();
		stop();
	});
	test('taking something back tells browsers what remains, without a reload', () => {
		const { id, a } = world();
		const got: any[] = [];
		const seat = turn(id);
		const stop = app.lobbies.listen(id, a.seat, app.lobbies.get(id)!.seq, (m: any) => got.push(m));
		run(id, seat, { do: 'act', action: { do: 'shapeLand', terrain: 'desert', hexes: [land(id)] } });
		const from = app.lobbies.get(id)!.seq;
		run(id, seat, { do: 'undo' });
		expect(got.some((m) => m.t === 'reload')).toBe(false);
		const back = got.find((m) => m.t === 'back');
		expect(back).toMatchObject({ from, state: state(id) });
		expect(back.events.map((e: any) => e.type)).toEqual(['undo']);
		// One's own undo is no news.
		expect(app.lobbies.view(id, a.seat).log.some((e) => e.type === 'undo')).toBe(false);
		stop();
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

describe('public numbers', () => {
	const LATER = 11 * 60_000;
	let now = Date.now();
	const numbers = () => app.statistics.numbers((now += LATER));
	const play = (id: string, rounds: number) => {
		const to = state(id).round + rounds;
		while (state(id).round < to) run(id, turn(id), { do: 'endTurn' });
	};

	test('a deleted world leaves only its sums', async () => {
		const before = await numbers();
		const { id } = world();
		play(id, 3);
		const full = await numbers();
		expect(full.worlds).toBe(before.worlds + 1);
		expect(full.sums.worlds).toBe(before.sums.worlds + 1);
		expect(full.sums.years).toBe(before.sums.years + 1500);
		app.lobbies.remove(id);
		const after = await numbers();
		expect(after.sums).toEqual(full.sums);
		expect({ ...after, at: 0, sums: 0 }).toEqual({ ...before, at: 0, sums: 0 });
		expect(app.db.select().from(app.schema.tally).where(eq(app.schema.tally.lobby, id)).all()).toEqual([]);
	});
	test('taking back a round never lowers a sum, and it is not counted twice afterwards', async () => {
		const { id, a } = world();
		play(id, 2);
		const high = await numbers();
		const first = app.lobbies.get(id)!.log.filter((e) => e.type === 'round')[1];
		run(id, a.seat, { do: 'propose', subject: { k: 'rollback', seq: first.cmd, reason: 'x' } });
		const vote = Object.values(state(id).votes)[0];
		if (vote)
			for (const seat of vote.eligible)
				if (state(id).votes[vote.id]) run(id, seat, { do: 'vote', vote: vote.id, yes: true });
		expect(state(id).round).toBe(1);
		expect((await numbers()).sums).toEqual(high.sums);
		play(id, 2);
		expect((await numbers()).sums.rounds).toBe(high.sums.rounds);
		play(id, 1);
		expect((await numbers()).sums.rounds).toBe(high.sums.rounds + 1);
	});
	test('practice worlds and worlds without a first age never count, not even when deleted', async () => {
		const before = await numbers();
		const idle = app.lobbies.create('Idle', 'en');
		const { id } = world();
		app.db.update(app.schema.lobby).set({ practice: true }).where(eq(app.schema.lobby.id, id)).run();
		play(id, 1);
		expect({ ...(await numbers()), at: 0 }).toEqual({ ...before, at: 0 });
		app.lobbies.remove(id);
		app.lobbies.remove(idle);
		expect({ ...(await numbers()), at: 0 }).toEqual({ ...before, at: 0 });
	});
	test('nothing secret or typed in gets out, and many visits count only once', async () => {
		const { id, a } = world(200, [['rules.gods', true]]);
		run(id, turn(id), {
			do: 'act',
			action: { do: 'shapeLand', terrain: 'forest', hexes: [land(id)], size: 3, story: 'Quietwood grew.' }
		});
		const [one, two] = await Promise.all([numbers(), app.statistics.numbers(now)]);
		expect(two).toBe(one);
		expect(await app.statistics.numbers(now + 1000)).toBe(one);
		const all = JSON.stringify(one);
		expect(all).not.toMatch(/Quietwood|Ann|Ben/);
		for (const x of [id, a.seat, a.token]) expect(all).not.toContain(x);
		expect(one.groups.god).toEqual({});
	});
	test('deleting works even if a world cannot be counted', () => {
		const { id } = world();
		const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
		app.db.delete(app.schema.snapshot).where(eq(app.schema.snapshot.lobby, id)).run();
		app.db.update(app.schema.event).set({ body: '{broken' }).where(eq(app.schema.event.lobby, id)).run();
		app.lobbies.remove(id);
		expect(app.lobbies.row(id)).toBeUndefined();
		quiet.mockRestore();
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

	test('gods an omen concerns are told once, and nobody for a good one', () => {
		const w = world();
		const [a, b] = [w.a.seat, w.b.seat];
		const s = state(w.id);
		const race = { id: 'r1', name: 'X', gone: false, creators: [b], relations: {} };
		const omen = { id: 'w1', key: 'plague', mood: -1, hex: 5, hexes: [5], ref: { t: 'race', id: 'r1' }, paid: {} };
		const director = { quiet: 0, heat: 0, told: 1, last: [], omen };
		const after = { ...s, races: { r1: race }, director } as any;
		const told = (x: any, y: any) =>
			app.notify
				.notices(x, y, [])
				.filter((n) => n.key === 'push_omen')
				.map((n) => n.seat);
		expect(told(s, after)).toEqual([b]);
		expect(told(after, after)).toEqual([]);
		expect(told(s, { ...after, director: { ...director, omen: { ...omen, mood: 1 } } })).toEqual([]);
		expect(told(s, { ...after, races: { r1: { ...race, creators: [a, b] } } }).sort()).toEqual([a, b].sort());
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
		expect(sent.content).toBeUndefined();
	});

	test('Discord mentions exactly the player whose turn it is, and only if they asked for it', async () => {
		const { id, a, b } = world();
		const address = 'https://discord.com/api/webhooks/123/secret-part';
		app.db
			.insert(app.schema.webhook)
			.values({ lobby: id, address: app.crypto.seal(address), events: '["turn"]' })
			.run();
		const user = '123456789012345678';
		const next = turn(id) === a.seat ? b.seat : a.seat;
		app.db
			.update(app.schema.seat)
			.set({ discord: app.crypto.seal(user) })
			.where(eq(app.schema.seat.id, next))
			.run();
		expect(JSON.stringify(app.db.select().from(app.schema.seat).all())).not.toContain(user);
		// A name cannot ping anybody.
		run(id, next, {
			do: 'profile',
			name: '@everyone',
			color: state(id).seats[next].color,
			symbol: state(id).seats[next].symbol
		});
		await settle();
		fetched.mockClear();
		run(id, turn(id), { do: 'endTurn' });
		await settle();
		expect(fetched).toHaveBeenCalledTimes(1);
		const sent = JSON.parse(fetched.mock.calls[0][1].body);
		expect(sent.content).toBe(`<@${user}> It is your turn.`);
		expect(sent.allowed_mentions).toEqual({ parse: [], users: [user] });
		// Whoever leaves is not mentioned any more.
		expect(app.notify.discordOf(next)).toBe(user);
		run(id, next, { do: 'leave' });
		expect(app.notify.discordOf(next)).toBeNull();
	});

	test('when everyone plays at once, a new round calls all of them', async () => {
		const { id, a, b } = world(200, [['turns.together', true]]);
		const address = 'https://discord.com/api/webhooks/123/secret-part';
		app.db
			.insert(app.schema.webhook)
			.values({ lobby: id, address: app.crypto.seal(address), events: '["turn"]' })
			.run();
		const users: Record<string, string> = { [a.seat]: '123456789012345678', [b.seat]: '223456789012345678' };
		for (const [seat, user] of Object.entries(users))
			app.db
				.update(app.schema.seat)
				.set({ discord: app.crypto.seal(user) })
				.where(eq(app.schema.seat.id, seat))
				.run();
		await settle();
		fetched.mockClear();
		run(id, a.seat, { do: 'endTurn' });
		await settle();
		expect(fetched).not.toHaveBeenCalled();
		run(id, b.seat, { do: 'endTurn' });
		await settle();
		const sent = JSON.parse(fetched.mock.calls[0][1].body);
		expect(sent.allowed_mentions.users.sort()).toEqual(Object.values(users));
		expect(sent.embeds[0].description).toBe('A new round begins. Everyone plays at once.');
	});

	test('a Discord ID is a number, copied as such or as a mention', () => {
		expect(discordUser(' 123456789012345678 ')).toBe('123456789012345678');
		expect(discordUser('<@!123456789012345678>')).toBe('123456789012345678');
		for (const x of ['', 'marl#1234', '1234', '@everyone', '<@&123456789012345678>', '123456789012345678 1'])
			expect(discordUser(x), x).toBeNull();
	});
});

describe('secret gods', () => {
	const on: [string, unknown][] = [
		['rules.gods', true],
		['rules.goals', true]
	];
	test('reach only the player who drew them, until the age ends', async () => {
		const { id, a, b } = world(200, on);
		const got: Record<string, any[]> = { a: [], b: [], guest: [] };
		const stops = [
			app.lobbies.listen(id, a.seat, 0, (m) => got.a.push(m)),
			app.lobbies.listen(id, b.seat, 0, (m) => got.b.push(m)),
			app.lobbies.listen(id, null, 0, (m) => got.guest.push(m))
		];
		const first = app.lobbies.view(id, a.seat).own!;
		const other = app.lobbies.view(id, b.seat).own!;
		expect(first.gods).toHaveLength(2);
		expect(first.kept).toBeNull();
		expect(first.gods.some((g) => other.gods.includes(g))).toBe(false);
		expect(app.lobbies.view(id, null).own).toBeNull();

		run(id, a.seat, { do: 'keepGod', n: 1 });
		expect(app.lobbies.run(id, a.seat, { do: 'keepGod', n: 0 })).toMatchObject({ ok: false, code: 'godKept' });
		expect(app.lobbies.view(id, a.seat).own).toEqual({ gods: first.gods, kept: 1 });
		// The choice itself is in nobody else's messages and in nothing that is stored for the history.
		expect(got.guest.some((m) => m.t === 'own')).toBe(false);
		expect(got.b.filter((m) => m.t === 'own').every((m) => String(m.own.gods) === String(other.gods))).toBe(true);
		const choice = app.lobbies.history(id).events.findLast((e) => e.type === 'godKept')!;
		expect(choice.data).toEqual({ quiet: true });
		expect(choice.p).toEqual([[`chosen.1:${a.seat}`, true]]);
		const saved = app.db.select().from(app.schema.snapshot).where(eq(app.schema.snapshot.lobby, id)).all();
		const seed = app.db.select().from(app.schema.secret).where(eq(app.schema.secret.seat, '')).all();
		const open = JSON.stringify([app.lobbies.history(id), app.lobbies.view(id, null), saved, got.guest]);
		for (const x of seed) expect(open).not.toContain(x.value);

		// A restart or taking something back deals nothing anew.
		const seat = turn(id);
		run(id, seat, { do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [land(id)], size: 3 } });
		run(id, seat, { do: 'undo' });
		stops.forEach((f) => f());
		app = await boot();
		expect(app.lobbies.view(id, a.seat).own).toEqual({ gods: first.gods, kept: 1 });
		expect(app.lobbies.view(id, b.seat).own).toEqual(other);

		for (const p of [a, b]) run(id, p.seat, { do: 'ageWish', on: true });
		while (state(id).age === 0) run(id, turn(id), { do: 'endTurn' });
		const shown = app.lobbies.history(id).events.find((e) => e.type === 'gods')!.data.list;
		expect(shown.find((x: any) => x.seat === a.seat).god).toBe(first.gods[1]);
		expect(shown.find((x: any) => x.seat === b.seat).god).toBe(other.gods[0]);
		expect(app.lobbies.view(id, a.seat).own!.kept).toBeNull();
	});
	test('worlds saved before the gods existed go on', async () => {
		const { id, a } = world();
		const row = app.db.select().from(app.schema.snapshot).where(eq(app.schema.snapshot.lobby, id)).get()!;
		const old = JSON.parse(row.state);
		for (const k of ['gods', 'deals', 'chosen', 'goals', 'acts', 'struck', 'swing', 'prophecies', 'epilogue'])
			delete old[k];
		delete old.settings.rules.gods;
		delete old.settings.rules.goals;
		app.db
			.update(app.schema.snapshot)
			.set({ state: JSON.stringify(old) })
			.where(eq(app.schema.snapshot.lobby, id))
			.run();
		app = await boot();
		const seat = turn(id);
		run(id, seat, {
			do: 'act',
			action: { do: 'catastrophe', name: 'Fall', terrain: 'ash', hexes: [land(id)] }
		});
		expect(state(id).struck).toHaveLength(1);
		for (const path of ['rules.gods', 'rules.goals']) {
			run(id, a.seat, { do: 'propose', subject: { k: 'setting', path, value: true } });
			const vote = Object.keys(state(id).votes)[0];
			for (const p of Object.keys(state(id).seats))
				if (state(id).votes[vote]) app.lobbies.run(id, p, { do: 'vote', vote, yes: true });
		}
		const { round } = state(id);
		while (state(id).round === round) run(id, turn(id), { do: 'endTurn' });
		expect(state(id).goals!.row).toHaveLength(3);
		expect(app.lobbies.view(id, a.seat).own!.gods).toHaveLength(2);
	});
});

test('a backup can be opened and holds the same worlds', async () => {
	const { id } = world();
	const file = await app.backup();
	expect(file).toMatch(/worlds-[\d-]+\.sqlite\.gz$/);
	const plain = gunzipSync(readFileSync(file));
	expect(statSync(file).size).toBeLessThan(plain.length / 4);
	const copy = new Database(plain);
	expect(copy.pragma('integrity_check', { simple: true })).toBe('ok');
	const count = (x: { prepare(q: string): any }) =>
		x.prepare('select count(*) n from event where lobby = ?').get(id).n as number;
	expect(count(copy)).toBe(count(app.sqlite));
	expect(count(copy)).toBeGreaterThan(5);
	copy.close();
});

test('backups made by hand go after 14 days as well', async () => {
	await app.backup();
	const daysAgo = (name: string, days: number) => {
		const file = join(dir, 'backups', name);
		writeFileSync(file, '');
		const at = new Date(Date.now() - days * 86_400_000);
		utimesSync(file, at, at);
	};
	daysAgo('manual.sqlite', 15);
	daysAgo('manual.sqlite-wal', 15);
	daysAgo('manual-before-update.sqlite', 13);
	daysAgo('notes.txt', 99);
	for (let i = 1; i < 20; i++)
		daysAgo(`worlds-${new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)}.sqlite`, i);
	await app.backup();
	const left = readdirSync(join(dir, 'backups'));
	expect(left).not.toContain('manual.sqlite');
	expect(left).not.toContain('manual.sqlite-wal');
	// What is still allowed to stay is compressed, and keeps its date.
	expect(left).toEqual(expect.arrayContaining(['manual-before-update.sqlite.gz', 'notes.txt']));
	const at = statSync(join(dir, 'backups', 'manual-before-update.sqlite.gz')).mtimeMs;
	expect(Math.round((Date.now() - at) / 86_400_000)).toBe(13);
	expect(left.filter((f) => f.startsWith('worlds-'))).toHaveLength(14);
	expect(left.filter((f) => f.startsWith('worlds-') && !f.endsWith('.gz'))).toEqual([]);
});

describe('NPC gods', () => {
	const add = (id: string, seat: string) => run(id, seat, { do: 'npc', name: 'Gor', temper: 'mother' });
	const npc = (id: string) => Object.values(state(id).seats).find((p) => p.npc)!.id;
	const deadline = (id: string) =>
		app.db.select().from(app.schema.lobby).where(eq(app.schema.lobby.id, id)).get()!.deadline;
	/** Goes on with the turns of people until a new round has begun. */
	async function round(id: string) {
		const { round: from } = state(id);
		for (let i = 0; state(id).round === from && i < 400; i++) {
			const s = state(id);
			if (s.stage === 'turns' && !s.seats[turn(id)].npc) run(id, turn(id), { do: 'endTurn' });
			else await settle();
		}
		expect(state(id).round).toBe(from + 1);
	}

	test('play by themselves', async () => {
		const { id, a } = world(20);
		add(id, a.seat);
		await round(id);
		await round(id);
		const deeds = app.lobbies.get(id)!.log.filter((e) => e.seat === npc(id));
		expect(deeds.some((e) => typeof e.data.paid === 'number')).toBe(true);
		expect(deeds.some((e) => e.type === 'endTurn')).toBe(true);
	});

	test('send no messages to the player whose place they have taken', async () => {
		const { id, a, b } = world(20);
		const keys = '{"p256dh":"x","auth":"y"}';
		const endpoint = 'https://updates.push.services.mozilla.com/wpush/v2/npc';
		app.db.insert(app.schema.push).values({ endpoint, seat: b.seat, keys, events: '["turn"]' }).run();
		await round(id);
		await settle();
		expect(push.send).toHaveBeenCalled();
		run(id, b.seat, { do: 'leave' });
		run(id, a.seat, { do: 'npc', seat: b.seat, name: 'Gor' });
		await settle();
		push.send.mockClear();
		await round(id);
		await round(id);
		await settle();
		expect(push.send).not.toHaveBeenCalled();
	});

	test('go on after a restart in the middle of their turn', async () => {
		const { id, a } = world(20);
		add(id, a.seat);
		await round(id);
		while (!state(id).seats[turn(id)].npc) run(id, turn(id), { do: 'endTurn' });
		// The clock makes sure that the turn is not forgotten.
		expect(deadline(id)).toBeGreaterThan(Date.now());
		app = await boot();
		expect(state(id).seats[turn(id)].npc).toBeTruthy();
		expect(app.npc.wake(id)).toBe(true);
		await round(id);
	});

	test('do nothing in a world that everyone has left', async () => {
		const { id, a, b } = world(20);
		add(id, a.seat);
		await round(id);
		run(id, a.seat, { do: 'leave' });
		run(id, b.seat, { do: 'leave' });
		const { seq } = app.lobbies.get(id)!;
		expect(app.npc.wake(id)).toBe(false);
		await settle();
		expect(app.lobbies.get(id)!.seq).toBe(seq);
	});
});

describe('orders in battle', () => {
	test('stay with the player who gave them until both sides are ready', async () => {
		const { id, a, b } = world(400, [
			['rules.orders', true],
			['ages.min.0', 90]
		]);
		const s = () => state(id);
		const until = (seat: string) => {
			while (turn(id) !== seat || s().stage !== 'turns') run(id, turn(id), { do: 'endTurn' });
		};
		const act = (seat: string, action: any) => (until(seat), run(id, seat, { do: 'act', action }));
		const grass = s().map!.terrain.flatMap((x, i) => (x === 'grass' ? [i] : []));
		const hex = grass.find((h) => grass.includes(h + 1) && h % 16 < 15)!;
		const hosts = [a, b].map(({ seat }, i) => {
			act(seat, { do: 'createRace', kind: i ? 'orc' : 'elf', name: `Folk ${i}`, hex: hex + i });
			const race = Object.values(s().races).at(-1)!.id;
			act(seat, { do: 'commandRace', race, task: 'city', name: `Town ${i}`, hex: hex + i, reason: 'near' });
			const city = Object.values(s().cities).at(-1)!.id;
			act(seat, { do: 'commandCity', city, task: 'army', name: `Host ${i}` });
			return { race, army: Object.values(s().armies).at(-1)!.id };
		});
		act(b.seat, { do: 'commandRace', race: hosts[1].race, task: 'march', army: hosts[1].army, to: hex, attack: true });
		while (!Object.keys(s().battles).length) run(id, turn(id), { do: 'endTurn' });
		const battle = Object.keys(s().battles)[0];

		const got: Record<string, any[]> = { a: [], b: [], guest: [] };
		const stops = [
			app.lobbies.listen(id, a.seat, app.lobbies.get(id)!.seq, (m) => got.a.push(m)),
			app.lobbies.listen(id, b.seat, app.lobbies.get(id)!.seq, (m) => got.b.push(m)),
			app.lobbies.listen(id, null, app.lobbies.get(id)!.seq, (m) => got.guest.push(m))
		];
		const orders = { [`${hosts[1].army}_light`]: { do: 'flank', at: `${hosts[0].army}_light` } };
		run(id, b.seat, { do: 'orders', battle, orders: { ...orders, nonsense: { do: 'flank' } } });
		expect(app.lobbies.view(id, b.seat).own!.orders).toEqual({ [battle]: orders });
		expect(got.b.findLast((m) => m.t === 'own').own.orders).toEqual({ [battle]: orders });
		// Not in what anybody else sees, not in the history and not in the exported world.
		const open = JSON.stringify([
			app.lobbies.history(id),
			app.lobbies.view(id, null),
			app.lobbies.view(id, a.seat),
			got.a,
			got.guest
		]);
		expect(open).not.toContain('flank');
		stops.forEach((f) => f());

		// They survive a restart and are used as soon as the other side is ready.
		app = await boot();
		run(id, a.seat, { do: 'orders', battle, orders: {} });
		const e = app.lobbies.history(id).events.findLast((x) => x.type === 'field')!;
		expect(e.data.rounds[0].lines.map((l: any) => l.do)).toEqual(['flank', 'hold']);
		expect(app.lobbies.view(id, b.seat).own).toBeNull();
	});
});

describe('a thousand years later', () => {
	const lines = [{ a: 1, r: 4, y: 900, en: 'Sun creates a people.', de: 'Sonne erschafft ein Volk.' }];
	/** What the page sends, without the network. */
	function follow(old: string | null, shared = true) {
		const id = app.lobbies.create('Later', 'en');
		const { seat, token } = app.lobbies.addSeat(id, 'en');
		run(id, seat, { do: 'join', name: 'Cat' });
		const map = state(world().id).map;
		run(id, seat, { do: 'before', name: 'Test', map, things: [{ t: 'race', name: 'Aerindi', kind: 'elf', hex: 3 }] });
		app.past.keep(id, app.past.readLines(lines), old, shared);
		return { id, seat, token };
	}
	const visit = (id: string, cookies: Record<string, string>) =>
		app.access.access({ cookies: { get: (k: string) => cookies[k] }, url: new URL('https://example.org') } as any, id);

	test('both worlds are open to the players of both, but to nobody else', () => {
		const old = world();
		const late = follow(old.id);
		expect(app.past.older(late.id)).toBe(old.id);
		expect(app.past.younger(old.id)).toEqual([{ id: late.id, name: 'Later' }]);
		expect(visit(old.id, { [`cow_${late.id}`]: late.token })).toMatchObject({ seat: null, viewer: true });
		expect(visit(late.id, { [`cow_${old.id}`]: old.b.token })).toMatchObject({ seat: null, viewer: true });
		expect(visit(old.id, {})).toMatchObject({ seat: null, viewer: false });
		expect(visit(old.id, { [`cow_${late.id}`]: old.a.token })).toMatchObject({ viewer: false });
		// Whoever has left the new world no longer reads the old one.
		run(old.id, old.b.seat, { do: 'leave' });
		expect(visit(late.id, { [`cow_${old.id}`]: old.b.token })).toMatchObject({ viewer: false });
	});
	test('without the host of the old world nothing is opened', () => {
		const old = world();
		const late = follow(old.id, false);
		expect(app.past.older(late.id)).toBeNull();
		expect(app.past.younger(old.id)).toEqual([]);
		expect(visit(old.id, { [`cow_${late.id}`]: late.token })).toMatchObject({ viewer: false });
		expect(visit(late.id, { [`cow_${old.id}`]: old.a.token })).toMatchObject({ viewer: false });
	});
	test('the old chronicle outlives the old world and goes with the new one', async () => {
		const old = world();
		const late = follow(old.id);
		app.lobbies.remove(old.id);
		expect(app.past.linesOf(late.id)).toEqual(lines);
		expect(app.past.older(late.id)).toBeNull();
		app = await boot();
		expect(state(late.id).before!.name).toBe('Test');
		expect(app.past.linesOf(late.id)).toEqual(lines);
		app.lobbies.remove(late.id);
		expect(app.past.linesOf(late.id)).toEqual([]);
	});
	test('a map of its own takes the old chronicle away again', () => {
		const late = follow(null);
		run(late.id, late.seat, { do: 'relic' });
		expect(app.past.linesOf(late.id)).toEqual(lines);
		run(late.id, late.seat, { do: 'before', off: true });
		expect(app.past.linesOf(late.id)).toEqual([]);
	});
	test('only short plain text gets into the old chronicle', () => {
		const long = 'x'.repeat(10_000);
		const [x, ...rest] = app.past.readLines([
			{ a: 9, r: -4, y: 'x', en: `A\u0000B${long}`, told: [long, 5, '', { a: 1 }], more: 1 },
			...[null, 5, {}, { en: 7 }]
		]);
		expect(rest).toEqual([]);
		expect(x).toMatchObject({ a: 2, r: 0, y: 0 });
		expect(x.en.startsWith('ABx')).toBe(true);
		expect([x.en.length, x.de.length, x.told!.length, x.told![0].length]).toEqual([600, 600, 1, 4000]);
		expect(Object.keys(x).sort()).toEqual(['a', 'de', 'en', 'r', 'told', 'y']);
		expect(app.past.readLines('x')).toEqual([]);
		expect(app.past.readLines(Array(9000).fill(lines[0]))).toHaveLength(8000);
	});
});

describe('companion worlds', () => {
	const table = () => {
		const id = app.lobbies.create('Paper', 'en');
		const a = app.lobbies.addSeat(id, 'en').seat;
		run(id, a, { do: 'join', name: 'Ann' });
		run(id, a, { do: 'paper', on: true });
		const b = app.lobbies.addSeat(id, 'en').seat;
		run(id, a, { do: 'player', id: b, name: 'Ben' });
		run(id, a, { do: 'begin' });
		return { id, a, b, state: () => app.lobbies.get(id)!.state };
	};
	test('keep corrections over a restart, and a correction builds on the last one', async () => {
		const { id, a } = table();
		run(id, a, { do: 'dice' });
		run(id, a, { do: 'deed', key: 'shapeLand', seat: a, name: 'Hill' });
		const { seq } = app.lobbies.get(id)!.log.findLast((e) => e.type === 'land')!;
		const before = app.lobbies.get(id)!.state.seats[a].power;
		run(id, a, { do: 'fix', seq, paid: 1 });
		run(id, a, { do: 'fix', seq, paid: 2 });
		app = await boot();
		run(id, a, { do: 'fix', seq, remove: true });
		const { state } = app.lobbies.get(id)!;
		expect(state.seats[a].power).toBe(before + state.settings.costs.shapeLand[0]);
	});
	test('a phone takes the seat of somebody at the table, once', () => {
		const { id, b, state } = table();
		expect(app.lobbies.run(id, null, { do: 'takeOver', seat: b, name: 'Ben' })).toMatchObject({ ok: true });
		expect(state().seats[b].table).toBeUndefined();
		expect(app.lobbies.run(id, null, { do: 'takeOver', seat: b, name: 'Eve' })).toMatchObject({ ok: false });
	});
	test('photos of the map may come from everyone, for every age that has begun', () => {
		const { id, a, b, state } = table();
		expect(app.pictures.may(state(), b, 'map:0')).toBe(true);
		expect(app.pictures.may(state(), a, 'map:1')).toBe(false);
		expect(app.pictures.may(state(), a, 'map:7')).toBe(false);
		expect(app.pictures.may(app.lobbies.get(world().id)!.state, a, 'map:0')).toBe(false);
		app.pictures.agree(a);
		expect(app.pictures.put(id, a, 'map:0', new Uint8Array(PICTURE_SIZE + 1))).toBe('file');
		expect(app.pictures.put(id, a, 'map:0', new Uint8Array(PHOTO_SIZE + 1))).toBe('size');
	});
	test('call nobody to a turn', async () => {
		const { id, a } = table();
		await settle();
		push.send.mockClear();
		run(id, a, { do: 'dice' });
		await settle();
		expect(push.send).not.toHaveBeenCalled();
	});
});
