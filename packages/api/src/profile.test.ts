import { AppError } from '@laffa/shared'
import { describe, expect, it } from 'vitest'

import { createFakeClient } from './fake-client'
import { fetchSessionProfile, updateProfileLocale } from './profile'

const row = {
  id: 'user-1',
  role: 'merchant',
  status: 'pending',
  full_name: 'Test Name',
  phone: '+201012345678',
  locale: 'en',
  invite_code: 'ABC123',
}

describe('fetchSessionProfile', () => {
  it('reads the row of the user from profiles', async () => {
    const { client, from, query } = createFakeClient({ row: { data: row, error: null } })

    await expect(fetchSessionProfile(client, 'user-1')).resolves.toStrictEqual({
      id: 'user-1',
      role: 'merchant',
      status: 'pending',
      fullName: 'Test Name',
      phone: '+201012345678',
      locale: 'en',
      inviteCode: 'ABC123',
    })
    expect(from).toHaveBeenCalledExactlyOnceWith('profiles')
    expect(query.select).toHaveBeenCalledExactlyOnceWith(
      'id, role, status, full_name, phone, locale, invite_code',
    )
    expect(query.eq).toHaveBeenCalledExactlyOnceWith('id', 'user-1')
    expect(query.maybeSingle).toHaveBeenCalledOnce()
  })

  it('returns null when there is no row', async () => {
    const { client } = createFakeClient({ row: { data: null, error: null } })

    await expect(fetchSessionProfile(client, 'user-1')).resolves.toBeNull()
  })

  it.each([
    [{ code: '42501', message: 'permission denied' }, 401, 'not_authenticated'],
    [{ code: '42501', message: 'permission denied' }, 403, 'unknown'],
    [{ message: '<html>Bad gateway</html>' }, 502, 'network'],
    [{ code: '', message: 'TypeError: fetch failed' }, 0, 'network'],
  ])('throws an AppError for %o', async (error, status, code) => {
    const { client } = createFakeClient({ row: { data: null, error, status } })

    const promise = fetchSessionProfile(client, 'user-1')

    await expect(promise).rejects.toBeInstanceOf(AppError)
    await expect(promise).rejects.toMatchObject({ code, cause: error })
  })
})

describe('updateProfileLocale', () => {
  it('writes the locale of the user only', async () => {
    const { client, from, query } = createFakeClient()

    await updateProfileLocale(client, 'user-1', 'en')

    expect(from).toHaveBeenCalledExactlyOnceWith('profiles')
    expect(query.update).toHaveBeenCalledExactlyOnceWith({ locale: 'en' })
    expect(query.eq).toHaveBeenCalledExactlyOnceWith('id', 'user-1')
  })

  it('throws an AppError on an error', async () => {
    const error = { code: '42501', message: 'permission denied' }
    const { client } = createFakeClient({ row: { error, status: 403 } })

    await expect(updateProfileLocale(client, 'user-1', 'en')).rejects.toMatchObject({
      code: 'unknown',
      cause: error,
    })
  })
})
