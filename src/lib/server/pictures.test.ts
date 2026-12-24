import { describe, expect, test } from 'vitest';
import { inspect } from './pictures.ts';

/** The same tiny picture in every format, and again with details of a camera inside. */
const files = {
	jpeg: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCCiiiuA9g//9k=',
	jpegx:
		'/9j/4AAQSkZJRgABAQAAAQABAAD/4QAqRXhpZgAATU0AKgAAAAgAAQEPAAIAAAAHAAAAGgAAAABDYW1lcmEAAP/bAEMAFA4PEg8NFBIQEhcVFBgeMiEeHBwePSwuJDJJQExLR0BGRVBac2JQVW1WRUZkiGVtd3uBgoFOYI2XjH2Wc36BfP/bAEMBFRcXHhoeOyEhO3xTRlN8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fP/AABEIAAgACAMBIgACEQEDEQH/xAAfAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoWFxgZGiUmJygpKjQ1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4eLj5OXm5+jp6vHy8/T19vf4+fr/xAAfAQADAQEBAQEBAQEBAAAAAAAAAQIDBAUGBwgJCgv/xAC1EQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/AIKKKK4D2D//2Q==',
	webp: 'UklGRioAAABXRUJQVlA4TB4AAAAvB8ABAA9wROQr+F7Lef4jDQrSNmD8a96JjYj+BwI=',
	webpl: 'UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoIAAgAA4BaJbACdLoAA5gA/teV/Qo2UTXj/4IMADy9MPLljAAAAA==',
	webpx:
		'UklGRnQAAABXRUJQVlA4WAoAAAAIAAAABwAABwAAVlA4ICwAAACQAQCdASoIAAgAA4BaJbACdLoAA5gA/teV/Qo2UTXj/4IMADy9MPLljAAAAEVYSUYiAAAATU0AKgAAAAgAAQEPAAIAAAAHAAAAGgAAAABDYW1lcmEAAA==',
	png: 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAHklEQVR4nGM8EaDBgA0wYRUlQsKpwghNgpHqdmACAOXfA3uwjn9iAAAAAElFTkSuQmCC',
	pngx: 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAImVYSWZNTQAqAAAACAABAQ8AAgAAAAcAAAAaAAAAAENhbWVyYQAAFi7xMgAAAB5JREFUeJxjPBGgwYANMGEVJULCqcIITYKR6nZgAgDl3wN7sI5/YgAAAABJRU5ErkJggg=='
};
const bytes = (k: keyof typeof files) => new Uint8Array(Buffer.from(files[k], 'base64'));

describe('what may be uploaded', () => {
	test.each(['jpeg', 'webp', 'webpl', 'png'] as const)('plain %s', (k) => {
		const mime = `image/${k.startsWith('webp') ? 'webp' : k}`;
		expect(inspect(bytes(k))).toEqual({ mime, w: 8, h: 8 });
	});
	test.each(['jpegx', 'webpx', 'pngx'] as const)('hidden details are refused: %s', (k) => {
		expect(inspect(bytes(k))).toBeNull();
	});
	test.each(['jpeg', 'webp', 'webpl', 'png'] as const)('cut off or with something behind the end: %s', (k) => {
		const b = bytes(k);
		for (let n = 0; n < b.length; n++) expect(inspect(b.subarray(0, n))).toBeNull();
		expect(inspect(new Uint8Array([...b, ...Buffer.from('<script>alert(1)</script>')]))).toBeNull();
	});
	test('other files', () => {
		for (const x of ['', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'GIF89a', '<html></html>', 'RIFF'])
			expect(inspect(new TextEncoder().encode(x))).toBeNull();
	});
});
