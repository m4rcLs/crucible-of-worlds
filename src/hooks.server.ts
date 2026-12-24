import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { building } from '$app/env';
import { startJobs } from '#lib/server/jobs.ts';

if (!building) startJobs();

const themes = ['auto', 'light', 'dark'];
const motions = ['full', 'reduced', 'still'];

/** Letters that every page shows at once. The rest follows when it is needed. */
const early = /alegreya-(latin-wght-normal|sans-latin-400-normal)[^/]*\.woff2$/;

export const handle: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, async ({ locale }) => {
		const chosen = event.cookies.get('theme') ?? '';
		const theme = themes.includes(chosen) ? chosen : 'auto';
		const pace = event.cookies.get('motion') ?? '';
		const motion = motions.includes(pace) ? pace : 'full';
		const response = await resolve(event, {
			preload: ({ type, path }) => type === 'js' || type === 'css' || (type === 'font' && early.test(path)),
			transformPageChunk: ({ html }) =>
				html.replace('%lang%', locale).replace('%theme%', theme).replace('%motion%', motion)
		});
		response.headers.set('X-Content-Type-Options', 'nosniff');
		response.headers.set('Referrer-Policy', 'same-origin');
		response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
		return response;
	});

export const handleError: HandleServerError = ({ error, event }) => {
	const status = (error as { status?: number })?.status ?? 500;
	if (status >= 500)
		console.error(
			JSON.stringify({
				at: new Date().toISOString(),
				route: event.route.id,
				error: String((error as Error)?.stack ?? error)
			})
		);
};
