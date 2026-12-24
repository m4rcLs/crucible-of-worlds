// Load test: many worlds with four players each, all connected live and taking turns.
// Usage: node scripts/load.mjs [worlds=100] [seconds=30]   (needs a finished build)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const worlds = Number(process.argv[2] ?? 100);
const seconds = Number(process.argv[3] ?? 30);
const port = 4390;
const base = `http://localhost:${port}`;
const dir = mkdtempSync(join(tmpdir(), 'crucible-load-'));
const server = spawn('node', ['build'], {
	env: { ...process.env, PORT: port, ORIGIN: base, DATA_DIR: dir, ADDRESS_HEADER: 'x-forwarded-for', XFF_DEPTH: '1' },
	stdio: ['ignore', 'ignore', 'inherit']
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * p)]?.toFixed(0);
for (
	let i = 0;
	!(await fetch(`${base}/health`).then(
		(r) => r.ok,
		() => false
	));
	i++
) {
	if (i > 100) throw new Error('no server');
	await wait(100);
}
const answers = [];
const arrivals = [];
let failed = 0;

async function call(ip, path, body, cookie = '') {
	const t = performance.now();
	const r = await fetch(base + path, {
		method: 'POST',
		headers: { 'content-type': 'application/json', origin: base, 'x-forwarded-for': ip, cookie },
		body: JSON.stringify(body)
	});
	const json = await r.json().catch(() => ({}));
	if (!r.ok) throw new Error(`${path} ${r.status}`);
	return { json, cookie: r.headers.getSetCookie()[0]?.split(';')[0], ms: performance.now() - t };
}
async function world(n) {
	const ip = `10.0.${n >> 8}.${n & 255}`;
	const first = await call(ip, '/api/lobbies', { name: `World ${n}`, player: 'P0' });
	const { id } = first.json;
	const seats = { [first.json.seat]: first.cookie };
	for (let i = 1; i < 4; i++) {
		const r = await call(ip, `/api/l/${id}/join`, { name: `P${i}` });
		seats[r.json.seat] = r.cookie;
	}
	const run = (seat, command) => call(ip, `/api/l/${id}/cmd`, { command }, seats[seat]);
	const host = first.json.seat;
	await run(host, { do: 'setting', values: [['power.start', 90]] });
	for (let i = 0; i < 5; i++) await run(host, { do: 'advance' });
	const got = () =>
		fetch(`${base}/api/l/${id}/state`, { headers: { cookie: seats[host] } })
			.then((r) => r.json())
			.then((r) => r.state);
	const stop = new AbortController();
	const sent = { at: 0 };
	for (const cookie of Object.values(seats))
		fetch(`${base}/api/l/${id}/stream`, { headers: { cookie }, signal: stop.signal })
			.then(async (r) => {
				for await (const part of r.body)
					if (sent.at && Buffer.from(part).includes('"events"')) arrivals.push(performance.now() - sent.at);
			})
			.catch(() => {});
	return { run, got, stop, sent };
}
const started = performance.now();
const all = [];
for (let n = 0; n < worlds; n += 10)
	all.push(...(await Promise.all(Array.from({ length: Math.min(10, worlds - n) }, (_, i) => world(n + i)))));
console.log(
	`${worlds} worlds with ${worlds * 4} players ready after ${((performance.now() - started) / 1000).toFixed(1)} s`
);

const end = performance.now() + seconds * 1000;
await Promise.all(
	all.map(async (w, n) => {
		await wait((n / worlds) * 2000);
		while (performance.now() < end) {
			const s = await w.got();
			const seat = s.order[s.active];
			const hex = Math.floor(Math.random() * s.map.terrain.length);
			for (const command of [
				{ do: 'act', action: { do: 'shapeLand', terrain: 'forest', hexes: [hex], size: 3 } },
				{ do: 'endTurn' }
			]) {
				w.sent.at = performance.now();
				const r = await w.run(seat, command).catch(() => null);
				if (!r) failed++;
				else answers.push(r.ms);
				await wait(1000);
			}
		}
	})
);
const status = readFileSync(`/proc/${server.pid}/status`, 'utf8');
console.log(`${answers.length} commands in ${seconds} s, ${failed} failed`);
console.log(
	`answer: median ${percentile(answers, 0.5)} ms, 95 % ${percentile(answers, 0.95)} ms, worst ${percentile(answers, 1)} ms`
);
console.log(
	`news at the others: median ${percentile(arrivals, 0.5)} ms, 95 % ${percentile(arrivals, 0.95)} ms (${arrivals.length})`
);
console.log(`server memory: ${(Number(status.match(/VmRSS:\s+(\d+)/)[1]) / 1024).toFixed(0)} MB`);
for (const w of all) w.stop.abort();
server.kill();
rmSync(dir, { recursive: true, force: true });
