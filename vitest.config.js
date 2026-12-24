import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  // Playwright runs e2e.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
})
