import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { THEME_COLOR } from './head'

const globals = readFileSync(
  new URL('../../../ui/src/styles/globals.css', import.meta.url),
  'utf8',
)

describe('head tags', () => {
  it('uses the page background as the theme color', () => {
    expect(globals).toContain(`--background: ${THEME_COLOR};`)
  })
})
