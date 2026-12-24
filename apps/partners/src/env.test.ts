import { afterEach, describe, expect, it, vi } from 'vitest'

import { readEnv, supabaseConfig } from './env'

const valid = {
  VITE_SUPABASE_URL: 'https://project.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_key',
  VITE_WEB_URL: 'http://localhost:3000',
}

describe('readEnv', () => {
  it('returns the values the app uses', () => {
    expect(readEnv({ ...valid, MODE: 'test' })).toEqual(valid)
  })

  it('names every missing or invalid value in one error', () => {
    // The log prints codes, not messages.
    expect(() => readEnv({ ...valid, VITE_WEB_URL: '' })).toThrow(
      expect.objectContaining({ code: 'invalid env: VITE_WEB_URL' }),
    )
    const read = () => readEnv({ ...valid, VITE_SUPABASE_URL: 'project', VITE_WEB_URL: undefined })
    expect(read).toThrow(/VITE_SUPABASE_URL, VITE_WEB_URL.*\.env\.example/)
    expect(() => readEnv({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: '' })).toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/)
  })
})

describe('supabaseConfig', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('has the values and the cookie of this site', () => {
    for (const [name, value] of Object.entries(valid)) vi.stubEnv(name, value)
    expect(supabaseConfig()).toEqual({
      url: 'https://project.supabase.co',
      publishableKey: 'sb_publishable_key',
      cookieName: 'laffa-partners-auth',
    })
  })

  it('fails if any value is missing', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    expect(() => supabaseConfig()).toThrow(/VITE_SUPABASE_URL/)
  })
})
