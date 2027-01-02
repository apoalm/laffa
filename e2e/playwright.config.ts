import { fileURLToPath } from 'node:url'

import { defineConfig, devices } from '@playwright/test'

import { PARTNERS, PUSH_KEY, stack, WEB } from './helpers'

const isCi = Boolean(process.env.CI)

/** Built here, so the sites under test can only talk to the local stack, whatever .env.local says. */
const site = (name: 'web' | 'partners', url: string) => ({
  command: 'pnpm run build && pnpm run preview',
  cwd: fileURLToPath(new URL(`../apps/${name}`, import.meta.url)),
  url: `${url}/login`,
  // A running dev server may use laffa-dev.
  reuseExistingServer: false,
  timeout: 120_000,
  env: {
    VITE_SUPABASE_URL: stack.apiUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: stack.publishableKey,
    VITE_WEB_URL: WEB,
    VITE_PARTNERS_URL: PARTNERS,
    // CI has no bunny.net, so public photos lead nowhere.
    VITE_MEDIA_HOST: 'media.laffa.test',
    VITE_PUSH_PUBLIC_KEY: PUSH_KEY,
  },
})

export default defineConfig({
  webServer: [site('web', WEB), site('partners', PARTNERS)],
  fullyParallel: true,
  forbidOnly: isCi,
  workers: 2,
  retries: isCi ? 1 : 0,
  timeout: 45_000,
  // Before the limit of the job, which would leave no report.
  globalTimeout: isCi ? 10 * 60_000 : 0,
  expect: { timeout: 10_000 },
  // The trace holds what the browser sent: accounts and tokens of a stack that is gone after the run.
  // The secret key never reaches the browser.
  use: { trace: 'on-first-retry' },
  projects: [
    { name: 'chromium', use: { viewport: { width: 390, height: 844 } } },
    // Everything on an iPhone runs on the engine of Safari. The tests with this tag do the whole journey there as well.
    { name: 'iphone', grep: /@iphone/, use: devices['iPhone 16'] },
  ],
  reporter: isCi ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
})
