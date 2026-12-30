import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { test as base, expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

export class Server {
	dir = mkdtempSync(path(tmpdir(), 'crucible-e2e-'));
	port: number;
	url: string;
	private child: ChildProcess | null = null;
	constructor(port: number) {
		this.port = port;
		this.url = `http://localhost:${port}`;
	}
	async start() {
		const env = {
			...process.env,
			PORT: String(this.port),
			ORIGIN: this.url,
			DATA_DIR: this.dir,
			ADDRESS_HEADER: 'x-forwarded-for',
			XFF_DEPTH: '1',
			NPC_PACE: '250'
		};
		this.child = spawn('node', ['build'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
		for (let i = 0; i < 100; i++) {
			if (
				await fetch(`${this.url}/health`).then(
					(r) => r.ok,
					() => false
				)
			)
				return;
			await new Promise((r) => setTimeout(r, 100));
		}
		throw new Error('The server did not start');
	}
	async stop(signal: NodeJS.Signals = 'SIGTERM') {
		const { child } = this;
		if (!child) return;
		this.child = null;
		const over = new Promise((r) => child.once('exit', r));
		child.kill(signal);
		await over;
	}
}

export const test = base.extend<{ watch: (page: Page) => void; tidy: void }, { server: Server }>({
	server: [
		// eslint-disable-next-line no-empty-pattern
		async ({}, use, info) => {
			const s = new Server(Number(process.env.E2E_PORT ?? 4300) + info.workerIndex);
			await s.start();
			await use(s);
			await s.stop();
			rmSync(s.dir, { recursive: true, force: true });
		},
		{ scope: 'worker' }
	],
	/** Closes what a test has opened. Otherwise all those worlds stay alive and slow down every later test. */
	tidy: [
		async ({ browser }, use) => {
			await use();
			await Promise.all(browser.contexts().map((c) => c.close()));
		},
		{ auto: true }
	],
	/** Fails the test on script errors, blocked content and any request to another site. */
	// eslint-disable-next-line no-empty-pattern
	watch: async ({}, use) => {
		const problems: string[] = [];
		await use((page) => {
			page.on('pageerror', (e) => problems.push(String(e)));
			page.on('console', (m) => {
				if (m.type() === 'error' && /Content.Security|Svelte|TypeError/i.test(m.text())) problems.push(m.text());
			});
			page.on('request', (r) => {
				const u = new URL(r.url());
				if (/^(https?|wss?):$/.test(u.protocol) && u.hostname !== 'localhost') problems.push(`external: ${r.url()}`);
			});
		});
		expect(problems).toEqual([]);
	}
});
export { expect };

let visitors = 0;
/** Every visitor comes from an own address, as in real life. The server limits what one address may do. */
export const visitor = (server: Server): BrowserContextOptions => ({
	baseURL: server.url,
	extraHTTPHeaders: { 'x-forwarded-for': `10.1.${++visitors >> 8}.${visitors & 255}` }
});

export async function person(browser: Browser, server: Server, options: BrowserContextOptions = {}) {
	const context = await browser.newContext({ ...visitor(server), reducedMotion: 'reduce', ...options });
	// The introduction has its own test.
	await context.addInitScript(() => {
		if (!localStorage.getItem('crucible')) localStorage.setItem('crucible', JSON.stringify({ seen: ['intro'] }));
	});
	const page = await context.newPage();
	page.on('dialog', (d) => d.accept());
	return page;
}
export async function create(page: Page, world: string, name: string) {
	await page.goto('/');
	await page.getByLabel('Name of the world').fill(world);
	await page.getByLabel('Your name').fill(name);
	await page.getByRole('button', { name: 'Create world' }).click();
	await expect(page).toHaveURL(/\/l\/\w+$/);
	return page.url();
}
export async function join(page: Page, url: string, name: string) {
	await page.goto(url);
	await page.getByLabel('Your name').fill(name);
	await page.getByRole('button', { name: 'Join' }).click();
	await expect(page.getByRole('contentinfo').getByText(name, { exact: true })).toBeVisible();
}
export const command = (page: Page, command: object) =>
	page.evaluate(async (c) => {
		const r = await fetch(`/api/l/${location.pathname.split('/')[2]}/cmd`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ command: c })
		});
		return r.json();
	}, command as any);
/** Skips the set-up phases. They have their own test. */
export async function begin(page: Page) {
	await command(page, { do: 'setting', values: [['power.start', 60]] });
	for (let i = 0; i < 5; i++) await command(page, { do: 'advance' });
	await expect(page.getByText(/First Age · Round 1/).first()).toBeVisible();
}
/** The entry in the list of powers, not the suggestion above it. */
export const power = (page: Page, name: string) =>
	page.getByRole('listitem').getByRole('button', { name: new RegExp(`^${name} \\d+$`) });
export const myTurn = (page: Page) => page.getByRole('button', { name: 'End turn', exact: true });
export async function active(...pages: Page[]) {
	await expect
		.poll(async () => (await Promise.all(pages.map((p) => myTurn(p).isVisible()))).filter(Boolean).length)
		.toBe(1);
	const at = (await Promise.all(pages.map((p) => myTurn(p).isVisible()))).indexOf(true);
	return { now: pages[at], other: pages.find((_, i) => i !== at)! };
}
export async function clickMap(page: Page, x = 0.5, y = 0.5) {
	const box = (await page.locator('canvas').first().boundingBox())!;
	await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
}
