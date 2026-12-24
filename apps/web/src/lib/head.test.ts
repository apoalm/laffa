import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { pageTitle, THEME_COLOR } from './head'

const globals = readFileSync(
  new URL('../../../../packages/ui/src/styles/globals.css', import.meta.url),
  'utf8',
)

describe('head tags', () => {
  it('uses the page background as the theme color', () => {
    expect(globals).toContain(`--background: ${THEME_COLOR};`)
  })

  it('titles a page in the language of the visitor', () => {
    expect(pageTitle('ar', (t) => t('account.title'))).toEqual({ meta: [{ title: 'حسابي | لفه' }] })
    expect(pageTitle('en', (t) => t('account.title'))).toEqual({ meta: [{ title: 'Account | Laffa' }] })
  })
})
