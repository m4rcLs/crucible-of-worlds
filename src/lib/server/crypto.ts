import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './db.ts';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const newToken = () => randomBytes(32).toString('base64url');
export const newId = () => randomBytes(12).toString('base64url').replace(/[-_]/g, 'x');
export const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const hash = (token: string) => createHash('sha256').update(token).digest('hex');
/** A shuffled pack that is always the same for the same seed. Nobody can work out the seed from cards already seen. */
export function shuffled(seed: string, pack: string, n: number): number[] {
	const list = Array.from({ length: n }, (_, i) => i);
	for (let i = n - 1; i > 0; i--) {
		const bits = createHmac('sha256', seed).update(`${pack}/${i}`).digest().readUIntBE(0, 6);
		const j = bits % (i + 1);
		[list[i], list[j]] = [list[j], list[i]];
	}
	return list;
}
export const d6 = () => randomInt(1, 7);
export const random = () => randomInt(0, 2 ** 32) / 2 ** 32;

let secret: Buffer | undefined;
/** Kept in its own file, so that a copy of the database alone does not reveal webhook addresses. */
function key(): Buffer {
	if (secret) return secret;
	const file = join(dataDir, 'secret.key');
	if (!existsSync(file)) writeFileSync(file, randomBytes(32), { mode: 0o600 });
	return (secret = readFileSync(file));
}
export function seal(text: string): string {
	const iv = randomBytes(12);
	const c = createCipheriv('aes-256-gcm', key(), iv);
	const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
	return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function unseal(text: string): string {
	const b = Buffer.from(text, 'base64');
	const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
	d.setAuthTag(b.subarray(12, 28));
	return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
