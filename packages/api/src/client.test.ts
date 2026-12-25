import { describe, expect, it } from 'vitest'

import { requireUser, sendOne } from './client'
import { createFakeClient } from './fake-client'

describe('requireUser', () => {
  it('accepts only the user that a form was opened for', async () => {
    const { client, auth } = createFakeClient()
    await expect(requireUser(client, 'user-1')).resolves.toBeUndefined()
    for (const other of ['user-2', null]) {
      await expect(requireUser(client, other)).rejects.toMatchObject({ code: 'not_authenticated' })
    }
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    await expect(requireUser(client, 'user-1')).rejects.toMatchObject({ code: 'not_authenticated' })
  })
})

describe('sendOne', () => {
  it('returns the row that was written', async () => {
    await expect(sendOne(Promise.resolve({ data: { id: 1 }, error: null, status: 200 }))).resolves.toEqual({ id: 1 })
  })

  it('refuses a write that rls turned into nothing', async () => {
    const nothing = { data: null, error: { code: 'PGRST116', message: 'no rows' }, status: 406 }
    await expect(sendOne(Promise.resolve(nothing))).rejects.toMatchObject({ code: 'not_allowed' })
  })

  it('refuses a write without the privilege for it', async () => {
    const denied = { data: null, error: { code: '42501', message: 'permission denied' }, status: 403 }
    await expect(sendOne(Promise.resolve(denied))).rejects.toMatchObject({ code: 'not_allowed' })
  })

  it('says that the session is over, and not that something is not allowed', async () => {
    // What the database answers to the anon key, which supabase-js sends without a session.
    const guest = { data: null, error: { code: '42501', message: 'permission denied' }, status: 401 }
    await expect(sendOne(Promise.resolve(guest))).rejects.toMatchObject({ code: 'not_authenticated' })
  })

  it('keeps every other failure', async () => {
    const raised = { data: null, error: { code: 'P0001', message: 'network' }, status: 400 }
    await expect(sendOne(Promise.resolve(raised))).rejects.toMatchObject({ code: 'network' })
  })
})
