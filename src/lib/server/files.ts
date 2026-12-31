import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { rmSync, statfsSync, statSync, utimesSync, writeSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const dataDir = resolve(process.env.DATA_DIR ?? 'data');
export const DAY = 86_400_000;
/** For how many days backups are kept, and pictures that only a backup still knows. The privacy notice names it. */
export const KEEP = 14;

const folder = join(dataDir, 'pictures');
/** Every picture is stored once, under the name of its content. Backups of the database only name it. */
const place = (hash: string) => join(folder, hash);

/** Writes a picture for good before the database may mention it. */
export function store(hash: string, body: Uint8Array) {
	const now = new Date();
	if (existsSync(place(hash)) && statSync(place(hash)).size === body.length) return utimesSync(place(hash), now, now);
	mkdirSync(folder, { recursive: true });
	const draft = `${place(hash)}.part`;
	const file = openSync(draft, 'w');
	try {
		for (let at = 0; at < body.length;) at += writeSync(file, body, at);
		fsyncSync(file);
	} finally {
		closeSync(file);
	}
	renameSync(draft, place(hash));
	const dir = openSync(folder, 'r');
	fsyncSync(dir);
	closeSync(dir);
}
export function load(hash: string): Buffer | null {
	try {
		return readFileSync(place(hash));
	} catch {
		return null;
	}
}
/**
 * Runs once a night, right after the backup. The date of a file says when it was last in use, so whatever no world
 * has used since the oldest backup goes. Half a day less, because no two nights are exactly 24 hours apart.
 */
export function sweepPictures(used: Set<string>, now = Date.now()) {
	if (!existsSync(folder)) return;
	for (const name of readdirSync(folder)) {
		const file = join(folder, name);
		if (used.has(name)) utimesSync(file, now / 1000, now / 1000);
		else if (statSync(file).mtimeMs < now - (KEEP - 0.5) * DAY) rmSync(file);
	}
}

/** Bytes that have to stay free on the disk, for the worlds themselves, backups and updates. */
const reserve = () => Number(process.env.MIN_FREE_MB ?? 2000) * 1e6;
export function free(): number {
	const disk = statfsSync(dataDir);
	return disk.bavail * disk.bsize;
}
export const roomFor = (bytes: number) => free() - bytes >= reserve();
