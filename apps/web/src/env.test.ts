import { describe, expect, it } from 'vitest'

import { readEnv } from './env'

const valid = {
  VITE_SUPABASE_URL: 'https://project.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_key',
  VITE_PARTNERS_URL: 'http://localhost:3001',
}

describe('readEnv', () => {
  it('returns the values the app uses', () => {
    expect(readEnv({ ...valid, MODE: 'test' })).toEqual(valid)
  })

  it('names every missing or invalid value in one error', () => {
    const read = () => readEnv({ ...valid, VITE_SUPABASE_URL: 'project', VITE_PARTNERS_URL: undefined })
    expect(read).toThrow(/VITE_SUPABASE_URL, VITE_PARTNERS_URL.*\.env\.example/)
    expect(() => readEnv({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: '' })).toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/)
  })
})
