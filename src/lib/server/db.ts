import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { eq } from 'drizzle-orm';
import { building } from '$app/env';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as schema from './schema.ts';

export const dataDir = resolve(process.env.DATA_DIR ?? 'data');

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
	migrate(db, { migrationsFolder: folder });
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

/** Consistent copy of the running database. Keeps the newest `keep` files, and copies made by hand for as many days. */
export async function backup(keep = 14): Promise<string> {
	const dir = join(dataDir, 'backups');
	mkdirSync(dir, { recursive: true });
	const file = join(dir, `worlds-${new Date().toISOString().slice(0, 10)}.sqlite`);
	await sqlite.backup(file);
	const old = readdirSync(dir)
		.filter((f) => /^worlds-\d{4}-\d\d-\d\d\.sqlite$/.test(f))
		.sort()
		.slice(0, -keep);
	// The privacy notice promises that no backup is older than this.
	const byHand = readdirSync(dir)
		.filter((f) => /^manual.*\.sqlite(-shm|-wal)?$/.test(f))
		.filter((f) => statSync(join(dir, f)).mtimeMs < Date.now() - keep * 86_400_000);
	for (const f of [...old, ...byHand]) rmSync(join(dir, f));
	return file;
}
