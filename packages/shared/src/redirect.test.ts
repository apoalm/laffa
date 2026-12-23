import { describe, expect, test } from 'vitest'

import { safeRedirect } from './redirect'

describe('safeRedirect', () => {
  test.each(['/', '/account?tab=1', '/stores/abc#menu', '/login-help', '/loginx'])(
    'keeps %s',
    (v) => expect(safeRedirect(v)).toBe(v),
  )

  test.each([
    undefined,
    '',
    'account',
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    '/account\\..\\x',
    'javascript:alert(1)',
    '/login',
    '/login?redirect=/account',
    '/login#code',
    '/login/code',
    '/\t/evil.com',
    '/\n//evil.com',
    '/account\u0000',
    '/account\u007F',
  ])('%j becomes /', (v) => expect(safeRedirect(v)).toBe('/'))
})
