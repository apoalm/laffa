import { describe, expect, it } from 'vitest'

import { hasSession } from './claims.ts'

const refused = (status: number | undefined) => ({ data: null, error: Object.assign(new Error('auth'), { status }) })

describe('hasSession', () => {
  it('is true for the claims of a user', () => {
    expect(hasSession({ data: { claims: { sub: 'user-1' } }, error: null })).toBe(true)
  })

  it('is false without a user, and for a token that Auth refuses', () => {
    expect(hasSession({ data: null, error: null })).toBe(false)
    expect(hasSession({ data: { claims: {} }, error: null })).toBe(false)
    expect(hasSession(refused(400))).toBe(false)
    expect(hasSession(refused(403))).toBe(false)
  })

  it.each([undefined, 0, 429, 500, 503])('throws when Auth could not answer (%s)', (status) => {
    expect(() => hasSession(refused(status))).toThrow('auth')
  })
})
