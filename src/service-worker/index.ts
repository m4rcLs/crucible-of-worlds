import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';

/** Messages from worlds, and faster loading. Pages and game data always come from the server. */
const CACHE = `crucible-${version}`;
const local = (path: string) => new URL(path, self.registration.scope).pathname;
const files = new Set([...immutable, ...assets].map((x) => local(x.path)));

self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (e) => {
	e.waitUntil(
		(async () => {
			for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
			await self.clients.claim();
		})()
	);
});

const offline = () => {
	const de = self.navigator.language.startsWith('de');
	const [title, text, again] = de
		? ['Keine Verbindung', 'Deine Welten sind sicher auf dem Server. Versuche es gleich noch einmal.', 'Noch einmal']
		: ['No connection', 'Your worlds are safe on the server. Please try again in a moment.', 'Try again'];
	return new Response(
		`<!doctype html><html lang="${de ? 'de' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>${title}</title><body style="font:1.1rem system-ui;text-align:center;padding:20vh 1rem"><h1>${title}</h1><p>${text}</p><p><a href="">${again}</a></p>`,
		{ status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }
	);
};

self.addEventListener('fetch', (e) => {
	const url = new URL(e.request.url);
	if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
	if (files.has(url.pathname))
		e.respondWith(
			(async () => {
				const cache = await caches.open(CACHE);
				const known = await cache.match(url.pathname);
				if (known) return known;
				const fresh = await fetch(e.request);
				if (fresh.status === 200) await cache.put(url.pathname, fresh.clone());
				return fresh;
			})()
		);
	else if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(offline));
});

self.addEventListener('push', (e) => {
	const m = (e.data?.json() ?? {}) as { title?: string; body?: string; url?: string; tag?: string };
	e.waitUntil(
		(async () => {
			const windows = await self.clients.matchAll({ type: 'window' });
			// Someone who is looking at this world right now sees the news there.
			const here = windows.some((w) => w.visibilityState === 'visible' && new URL(w.url).pathname === m.url);
			await self.registration.showNotification(m.title ?? 'Crucible of Worlds', {
				body: m.body,
				tag: m.tag,
				icon: '/icon-192.png',
				badge: '/badge.png',
				silent: here,
				data: { url: m.url ?? '/' }
			});
		})()
	);
});

self.addEventListener('notificationclick', (e) => {
	e.notification.close();
	const to = new URL(e.notification.data?.url ?? '/', self.location.origin);
	if (to.origin !== self.location.origin) return;
	e.waitUntil(
		(async () => {
			const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
			const open = windows.find((w) => new URL(w.url).pathname === to.pathname);
			if (open) await open.focus();
			else await self.clients.openWindow(to.href);
		})()
	);
});
