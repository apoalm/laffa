import { vi } from 'vitest'

import type { LaffaClient } from './client'

export type FakeResult = { data?: unknown; error?: unknown; status?: number }

const succeeded: FakeResult = { data: null, error: null, status: 200 }

/**
 * Stands in for supabase-js in tests: only the calls this package makes, each one recorded.
 * Every call succeeds unless a test replaces its answer.
 */
export function createFakeClient(answers: { row?: FakeResult } = {}) {
  const answer = () => vi.fn<(...args: unknown[]) => Promise<FakeResult>>().mockResolvedValue(succeeded)
  const auth = {
    signInWithOtp: answer(),
    verifyOtp: answer(),
    signInWithPassword: answer(),
    updateUser: answer(),
    signOut: answer(),
    getSession: answer().mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null }),
  }
  const rpc = answer()
  const functions = { invoke: answer() }

  // A table query is a chain that is awaited at its end.
  const row = Promise.resolve(answers.row ?? succeeded)
  const query = {
    select: vi.fn(() => query),
    update: vi.fn(() => query),
    eq: vi.fn(() => query),
    single: vi.fn(() => query),
    maybeSingle: vi.fn(() => query),
    then: row.then.bind(row),
  }
  const from = vi.fn(() => query)

  const client = { auth, rpc, from, functions } as unknown as LaffaClient
  return { client, auth, rpc, from, query, functions }
}
