import type { Ref } from '#lib/engine/index.ts';
import { PHOTO_SIDE, PHOTO_SIZE, PICTURE_KINDS, PICTURE_SIDE, PICTURE_SIZE } from '#lib/shared.ts';

export const pictured = (ref: Ref): boolean => (PICTURE_KINDS as readonly string[]).includes(ref.t);

/** Which part of a photo is taken: the middle, from 0 to 1, and how much it is enlarged. */
export interface Crop {
	x: number;
	y: number;
	zoom: number;
}
/** The square that is cut out, always inside the photo. */
export function square(w: number, h: number, c: Crop) {
	const side = Math.min(w, h) / Math.max(1, c.zoom);
	const at = (n: number, all: number) => Math.min(all - side, Math.max(0, n * all - side / 2));
	return { x: at(c.x, w), y: at(c.y, h), side };
}
export function paint(canvas: HTMLCanvasElement, image: ImageBitmap, c: Crop) {
	const g = canvas.getContext('2d')!;
	const q = square(image.width, image.height, c);
	g.imageSmoothingQuality = 'high';
	g.clearRect(0, 0, canvas.width, canvas.height);
	g.drawImage(image, q.x, q.y, q.side, q.side, 0, 0, canvas.width, canvas.height);
}
/** Draws the square anew. Only colours remain, everything else in the file is lost. */
export async function shrink(image: ImageBitmap, c: Crop): Promise<Blob | null> {
	const canvas = document.createElement('canvas');
	const side = Math.min(PICTURE_SIDE, Math.max(64, Math.round(square(image.width, image.height, c).side)));
	canvas.width = canvas.height = side;
	paint(canvas, image, c);
	return write(canvas, PICTURE_SIZE);
}
/** The same for a whole photo, only smaller. */
export async function fit(image: ImageBitmap): Promise<Blob | null> {
	const canvas = document.createElement('canvas');
	const by = Math.min(1, PHOTO_SIDE / Math.max(image.width, image.height));
	canvas.width = Math.max(1, Math.round(image.width * by));
	canvas.height = Math.max(1, Math.round(image.height * by));
	const g = canvas.getContext('2d')!;
	g.imageSmoothingQuality = 'high';
	g.drawImage(image, 0, 0, canvas.width, canvas.height);
	return write(canvas, PHOTO_SIZE);
}
async function write(canvas: HTMLCanvasElement, most: number): Promise<Blob | null> {
	for (const quality of [0.86, 0.72, 0.55, 0.35])
		for (const type of ['image/webp', 'image/jpeg']) {
			const b = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, quality));
			// Browsers that cannot write a format answer with another one.
			if (b?.type === type && b.size <= most) return b;
		}
	return null;
}
