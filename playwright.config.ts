import { defineConfig, devices } from '@playwright/test';

/** Runs against the finished build. Every worker starts its own server with an empty database. */
export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	// Browsers draw the map without a graphics card here. More at once would slow the computer down.
	workers: 1,
	// GitHub's computers draw the map several times slower, and not all of them are equally fast.
	timeout: process.env.CI ? 120_000 : 45_000,
	expect: { timeout: 8_000 },
	forbidOnly: !!process.env.CI,
	reporter: [['line']],
	use: {
		locale: 'en-GB',
		actionTimeout: 8_000,
		contextOptions: { reducedMotion: 'reduce' },
		trace: 'retain-on-failure'
	},
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] } }
	]
});
