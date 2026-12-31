import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { eq } from 'drizzle-orm';
import { building } from '$app/env';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { renameSync, rmSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { DAY, dataDir, KEEP, store } from './files.ts';
import * as schema from './schema.ts';

export { dataDir };

/** Until migration 0008 the pictures were in the database. They become files before it lets go of them. */
function takeOutPictures(sqlite: Database.Database): boolean {
	const columns = sqlite.pragma('table_info(picture)') as { name: string }[];
	if (!columns.some((x) => x.name === 'body')) return false;
	const rows = sqlite.prepare<[], { hash: string; body: Buffer }>('select hash, body from picture');
	for (const x of rows.iterate()) store(x.hash, x.body);
	return true;
}

function open() {
	// The build only looks at the routes and must not leave a database behind.
	if (!building) mkdirSync(dataDir, { recursive: true });
	const sqlite = new Database(building ? ':memory:' : join(dataDir, 'worlds.sqlite'));
	sqlite.pragma('journal_mode = WAL');
	sqlite.pragma('synchronous = FULL');
	sqlite.pragma('foreign_keys = ON');
	sqlite.pragma('busy_timeout = 5000');
	const db = drizzle(sqlite, { schema });
	const folder = [process.env.MIGRATIONS_DIR, 'drizzle', '/app/drizzle'].find((f) => f && existsSync(f));
	if (!folder) throw new Error('Migrations folder not found');
	const lighter = !building && takeOutPictures(sqlite);
	migrate(db, { migrationsFolder: folder });
	// Gives the space back that the pictures took.
	if (lighter) sqlite.exec('VACUUM');
	return { sqlite, db };
}

const shared = globalThis as unknown as { __cowDb?: ReturnType<typeof open> };
const opened = (shared.__cowDb ??= open());
export const sqlite = opened.sqlite;
export const db = opened.db;

export function metaValue(key: string, create: () => string): string {
	const row = db.select().from(schema.meta).where(eq(schema.meta.key, key)).get();
	if (row) return row.value;
	const value = create();
	db.insert(schema.meta).values({ key, value }).onConflictDoNothing().run();
	return db.select().from(schema.meta).where(eq(schema.meta.key, key)).get()!.value;
}

const NIGHTLY = /^worlds-(\d{4}-\d\d-\d\d)\.sqlite(\.gz)?$/;
const BY_HAND = /^manual.*\.sqlite(\.gz|-shm|-wal)?$/;

/** Compresses a copy of the database and removes the original. The date stays, because it decides when the copy goes. */
async function pack(from: string, to = `${from}.gz`) {
	const { atime, mtime } = statSync(from);
	const draft = `${to}.part`;
	await pipeline(createReadStream(from), createGzip({ level: 9 }), createWriteStream(draft, { flush: true }));
	utimesSync(draft, atime, mtime);
	renameSync(draft, to);
	rmSync(from);
}
/**
 * Consistent and compressed copy of the running database, without the pictures: those lie beside it as files.
 * Keeps the newest `keep` nights, and copies made by hand for as many days.
 */
export async function backup(keep = KEEP): Promise<string> {
	const dir = join(dataDir, 'backups');
	mkdirSync(dir, { recursive: true });
	const day = new Date().toISOString().slice(0, 10);
	const file = join(dir, `worlds-${day}.sqlite.gz`);
	const draft = join(dir, 'draft.sqlite');
	try {
		rmSync(draft, { force: true });
		await sqlite.backup(draft);
		const copy = new Database(draft);
		try {
			// One file that needs no others beside it.
			copy.pragma('journal_mode = DELETE');
			const found = copy.pragma('quick_check', { simple: true });
			if (found !== 'ok') throw new Error(`The backup is damaged: ${found}`);
		} finally {
			copy.close();
		}
		await pack(draft, file);
	} finally {
		for (const x of [draft, `${draft}-wal`, `${draft}-shm`, `${file}.part`]) rmSync(x, { force: true });
	}
	rmSync(join(dir, `worlds-${day}.sqlite`), { force: true });
	await tidy(dir, keep);
	return file;
}
/** The privacy notice promises that no backup is older than this. */
async function tidy(dir: string, keep: number) {
	const names = readdirSync(dir);
	const nights = [...new Set(names.flatMap((f) => f.match(NIGHTLY)?.[1] ?? []))].sort().slice(0, -keep);
	const old = names.filter((f) => {
		const night = f.match(NIGHTLY)?.[1];
		if (night) return nights.includes(night);
		return BY_HAND.test(f) && statSync(join(dir, f)).mtimeMs < Date.now() - keep * DAY;
	});
	for (const f of old) rmSync(join(dir, f));
	// Copies made by hand, or by earlier versions, are compressed as soon as nobody writes them any more.
	for (const f of names) {
		const path = join(dir, f);
		if (old.includes(f) || !f.endsWith('.sqlite') || !(NIGHTLY.test(f) || BY_HAND.test(f))) continue;
		if (statSync(path).mtimeMs > Date.now() - 3_600_000) continue;
		const wal = statSync(`${path}-wal`, { throwIfNoEntry: false });
		if (wal?.size) continue;
		for (const x of ['-wal', '-shm']) rmSync(path + x, { force: true });
		await pack(path);
	}
}
