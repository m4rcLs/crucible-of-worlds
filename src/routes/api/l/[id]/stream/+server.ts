import type { RequestHandler } from '@sveltejs/kit';
import { reader } from '#lib/server/access.ts';
import * as lobbies from '#lib/server/lobbies.ts';
import type { StreamMessage } from '#lib/shared.ts';

/** Live updates. The browser reports the last event it has, and the server sends the rest. */
export const GET: RequestHandler = (e) => {
	const id = e.params.id!;
	const { seat } = reader(e, id);
	if (seat) lobbies.visited(id);
	const since = Number(e.request.headers.get('last-event-id') ?? e.url.searchParams.get('since') ?? 0) || 0;
	const coder = new TextEncoder();
	let stop = () => {};
	const stream = new ReadableStream<Uint8Array>({
		start(out) {
			const write = (s: string) => {
				try {
					// A browser that no longer reads is cut off and will reconnect.
					if ((out.desiredSize ?? 0) < -500) throw new Error('slow');
					out.enqueue(coder.encode(s));
				} catch {
					stop();
				}
			};
			let off = () => {};
			const beat = setInterval(() => write(': ok\n\n'), 20_000);
			stop = () => {
				clearInterval(beat);
				off();
				stop = () => {};
				try {
					out.close();
				} catch {
					/* already closed */
				}
			};
			write('retry: 2000\n\n');
			off = lobbies.listen(id, seat, since, (m: StreamMessage) => {
				if (m.t === 'bye') return stop();
				const n = m.t === 'events' || m.t === 'back' ? `id: ${m.events.at(-1)?.seq}\n` : '';
				write(`${n}data: ${JSON.stringify(m)}\n\n`);
			});
		},
		cancel: () => stop()
	});
	return new Response(stream, {
		headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }
	});
};
