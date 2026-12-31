import { and, count, eq, ne, sum } from 'drizzle-orm';
import { find, type Game, type Ref, type SeatId } from '#lib/engine/index.ts';
import {
	MAP_PHOTO,
	PHOTO_SIDE,
	PHOTO_SIZE,
	PICTURE_KINDS,
	PICTURE_RULES,
	PICTURE_SIDE,
	PICTURE_SIZE,
	type Pictures
} from '#lib/shared.ts';
import { hash } from './crypto.ts';
import { db } from './db.ts';
import { load, roomFor, store, sweepPictures } from './files.ts';
import * as t from './schema.ts';

const MOST = 100;
/** Bytes of all pictures of a world together. */
const MOST_BYTES = 15_000_000;
/** The operator can switch pictures off for the whole site. */
export const enabled = () => process.env.PICTURES !== 'off';

export interface Checked {
	mime: 'image/jpeg' | 'image/png' | 'image/webp';
	w: number;
	h: number;
}
const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/**
 * Looks at the structure of a file, not at its name. Only plain pictures pass: no animation, nothing behind the end,
 * and no part that could say where, when or with what a photo was taken.
 */
export function inspect(b: Uint8Array): Checked | null {
	try {
		const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
		const found = b[0] === 0xff ? jpeg(b, v) : b[0] === 0x89 ? png(b, v) : webp(b, v);
		return found && found.w > 0 && found.h > 0 ? found : null;
	} catch {
		// Reading beyond the end: the file is cut off.
		return null;
	}
}
function jpeg(b: Uint8Array, v: DataView): Checked | null {
	if (v.getUint16(0) !== 0xffd8) return null;
	let size: Checked | null = null;
	let scans = 0;
	for (let i = 2; ;) {
		if (v.getUint8(i) !== 0xff) return null;
		const m = v.getUint8(i + 1);
		if (m === 0xd9) return size && scans && i + 2 === b.length ? size : null;
		const n = v.getUint16(i + 2);
		if (n < 2) return null;
		const at = i + 4;
		if ([0xc0, 0xc1, 0xc2].includes(m)) {
			if (size) return null;
			size = { mime: 'image/jpeg', h: v.getUint16(at + 1), w: v.getUint16(at + 3) };
		} else {
			const fine =
				[0xc4, 0xdb, 0xdd, 0xda].includes(m) ||
				(m === 0xe0 && text(b, at, 4) === 'JFIF') ||
				(m === 0xe2 && text(b, at, 11) === 'ICC_PROFILE') ||
				(m === 0xee && text(b, at, 5) === 'Adobe');
			if (!fine) return null;
		}
		i += 2 + n;
		if (m !== 0xda) continue;
		scans++;
		// The picture itself runs until the next real marker.
		while (v.getUint8(i) !== 0xff || b[i + 1] === 0 || (b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7)) i++;
	}
}
function png(b: Uint8Array, v: DataView): Checked | null {
	if (v.getUint32(0) !== 0x89504e47 || v.getUint32(4) !== 0x0d0a1a0a) return null;
	const fine = ['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'iCCP', 'sBIT', 'bKGD', 'pHYs'];
	let size: Checked | null = null;
	for (let i = 8; ;) {
		const n = v.getUint32(i);
		const kind = text(b, i + 4, 4);
		if (!fine.includes(kind) || (kind === 'IHDR') === !!size) return null;
		if (kind === 'IHDR') size = { mime: 'image/png', w: v.getUint32(i + 8), h: v.getUint32(i + 12) };
		i += 12 + n;
		if (kind === 'IEND') return i === b.length ? size : null;
	}
}
function webp(b: Uint8Array, v: DataView): Checked | null {
	if (text(b, 0, 4) !== 'RIFF' || text(b, 8, 4) !== 'WEBP') return null;
	if (v.getUint32(4, true) + 8 !== b.length) return null;
	let size: Checked | null = null;
	for (let i = 12; i < b.length;) {
		const kind = text(b, i, 4);
		const n = v.getUint32(i + 4, true);
		const at = i + 8;
		if (kind === 'VP8 ' && !size) {
			if (v.getUint8(at + 3) !== 0x9d || v.getUint8(at + 4) !== 0x01 || v.getUint8(at + 5) !== 0x2a) return null;
			size = { mime: 'image/webp', w: v.getUint16(at + 6, true) & 0x3fff, h: v.getUint16(at + 8, true) & 0x3fff };
		} else if (kind === 'VP8L' && !size) {
			if (v.getUint8(at) !== 0x2f) return null;
			const bits = v.getUint32(at + 1, true);
			size = { mime: 'image/webp', w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
		} else if (!['VP8X', 'ALPH', 'ICCP'].includes(kind)) return null;
		i = at + n + (n & 1);
		if (i > b.length) return null;
	}
	return size;
}

export const refOf = (key: string): Ref | null => {
	const m = key.match(/^([a-z]+):(\w{1,20})$/);
	return m && (PICTURE_KINDS as readonly string[]).includes(m[1]) ? ({ t: m[1], id: m[2] } as Ref) : null;
};
/** Does it still exist? The drawn map has a photo for every age that has begun. */
const exists = (s: Game, key: string): boolean => {
	const age = key.match(MAP_PHOTO);
	return age ? !!s.paper && Number(age[1]) <= s.age : !!find(s, refOf(key)!);
};
/** Creators and whoever leads the world. The photo of the map may come from any phone at the table. */
export function may(s: Game, seat: SeatId, key: string): boolean {
	if (MAP_PHOTO.test(key)) return exists(s, key);
	const ref = refOf(key);
	const x = ref && find(s, ref);
	return !!x && (x.by === seat || !!x.creators?.includes(seat) || s.host === seat || s.gm === seat);
}

export function pictures(id: string, seat: SeatId | null): Pictures {
	if (!enabled()) return { on: false, site: false, list: {}, agreed: false };
	const world = db.select({ on: t.lobby.pictures }).from(t.lobby).where(eq(t.lobby.id, id)).get();
	const rows = db
		.select({ key: t.picture.key, hash: t.picture.hash })
		.from(t.picture)
		.where(eq(t.picture.lobby, id))
		.all();
	const notice = seat ? db.select({ v: t.seat.notice }).from(t.seat).where(eq(t.seat.id, seat)).get()?.v : 0;
	return {
		on: world?.on ?? false,
		site: true,
		list: Object.fromEntries(rows.map((x) => [x.key, x.hash])),
		agreed: notice === PICTURE_RULES
	};
}
/** Remembers which version of the notice was confirmed, and when. */
export function agree(seat: SeatId) {
	db.update(t.seat).set({ notice: PICTURE_RULES, noticeAt: Date.now() }).where(eq(t.seat.id, seat)).run();
}
export function allow(id: string, on: boolean) {
	db.update(t.lobby).set({ pictures: on }).where(eq(t.lobby.id, id)).run();
}

/** Stores a picture, or says why not. */
export function put(id: string, seat: SeatId, key: string, body: Uint8Array): string | null {
	const now = pictures(id, seat);
	if (!now.on) return 'off';
	if (!now.agreed) return 'notice';
	const [side, size] = MAP_PHOTO.test(key) ? [PHOTO_SIDE, PHOTO_SIZE] : [PICTURE_SIDE, PICTURE_SIZE];
	if (body.length > size) return 'size';
	const found = inspect(body);
	if (!found || found.w > side || found.h > side) return 'file';
	const others = db
		.select({ n: count(), bytes: sum(t.picture.size).mapWith(Number) })
		.from(t.picture)
		.where(and(eq(t.picture.lobby, id), ne(t.picture.key, key)))
		.get()!;
	if (others.n >= MOST || (others.bytes ?? 0) + body.length > MOST_BYTES) return 'full';
	if (!roomFor(body.length)) return 'disk';
	const row = {
		hash: hash(Buffer.from(body).toString('base64')).slice(0, 16),
		mime: found.mime,
		seat,
		size: body.length,
		at: Date.now()
	};
	store(row.hash, body);
	db.insert(t.picture)
		.values({ lobby: id, key, ...row })
		.onConflictDoUpdate({ target: [t.picture.lobby, t.picture.key], set: row })
		.run();
	return null;
}
export function read(id: string, key: string) {
	if (!enabled()) return;
	const row = db
		.select()
		.from(t.picture)
		.where(and(eq(t.picture.lobby, id), eq(t.picture.key, key)))
		.get();
	const body = row && load(row.hash);
	return body ? { ...row, body } : undefined;
}
export function drop(id: string, key: string) {
	db.delete(t.picture)
		.where(and(eq(t.picture.lobby, id), eq(t.picture.key, key)))
		.run();
}
/** Whoever is forgotten leaves no pictures behind. */
export function dropOf(id: string, seat: SeatId) {
	db.delete(t.picture)
		.where(and(eq(t.picture.lobby, id), eq(t.picture.seat, seat)))
		.run();
}
/** After something was taken back: its number is given out again, and the next thing must not get its picture. */
export function prune(id: string, s: Game) {
	for (const { key } of db.select({ key: t.picture.key }).from(t.picture).where(eq(t.picture.lobby, id)).all())
		if (!exists(s, key)) drop(id, key);
}
/** Files that no world uses any more stay as long as the backups that name them. */
export const sweep = (now?: number) =>
	sweepPictures(
		new Set(
			db
				.selectDistinct({ hash: t.picture.hash })
				.from(t.picture)
				.all()
				.map((x) => x.hash)
		),
		now
	);
