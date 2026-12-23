import { describe, expect, test } from 'vitest'

import { safeRedirect } from './redirect'

describe('safeRedirect', () => {
  test.each([
    '/',
    '/account?tab=1',
    '/stores/abc#menu',
    '/login-help',
    '/loginx',
    '/files/a.b',
    '/..foo',
    '/foo../bar',
    '/.well-known/x',
    '/...',
    '/account?next=../x',
    '/account#/../x',
  ])(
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
    '/..//evil.com',
    '/.//evil.com',
    '/%2e%2e//evil.com',
    '/%2E%2E//evil.com',
    '/.%2e//evil.com',
    '/%2E.//evil.com',
    '/a/..//evil.com',
    '/./login',
    '/x/../login',
    '/%2e/login',
    '/account/..',
    '/a/.?x=1',
    '/Login',
    '/LOGIN?x=1',
  ])('%j becomes /', (v) => expect(safeRedirect(v)).toBe('/'))
})
