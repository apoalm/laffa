import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { createFakeClient } from './fake-client'
import { platformSettingsQuery, publicSettingsQuery, saveGeneralSettings, savePlatformSettings } from './settings'
import { createStubClient } from './stub-client'

const fetchSettings = (client: Parameters<typeof publicSettingsQuery>[0]) =>
  new QueryClient().fetchQuery({ ...publicSettingsQuery(client), retry: false })

describe('publicSettingsQuery', () => {
  it('reads the one row of app_settings', async () => {
    const { client, from, query } = createFakeClient({
      row: { data: { default_locale: 'en', support_phone: null }, error: null },
    })

    await expect(fetchSettings(client)).resolves.toStrictEqual({
      defaultLocale: 'en',
      supportPhone: null,
    })
    expect(from).toHaveBeenCalledExactlyOnceWith('app_settings')
    expect(query.select).toHaveBeenCalledExactlyOnceWith('default_locale, support_phone')
    expect(query.single).toHaveBeenCalledOnce()
  })

  it('fails with an AppError', async () => {
    const { client } = createFakeClient({
      row: { data: null, error: { code: 'PGRST116', message: 'no rows' }, status: 406 },
    })

    await expect(fetchSettings(client)).rejects.toMatchObject({ name: 'AppError', code: 'unknown' })
  })
})

describe('the settings of admins', () => {
  it('are read', async () => {
    const { client, calls } = createStubClient({ body: { driver_fee_cents: 300 } })
    await expect(new QueryClient().fetchQuery(platformSettingsQuery(client))).resolves.toEqual({ driver_fee_cents: 300 })
    expect(calls).toMatchObject([{ path: 'platform_settings' }])
  })

  it('are saved one card at a time', async () => {
    const { client, calls } = createStubClient({ body: { id: true } })
    await saveGeneralSettings(client, { default_locale: 'en', support_phone: null })
    await savePlatformSettings(client, { free_months: 0 })
    expect(calls).toMatchObject([
      { method: 'PATCH', path: 'app_settings', query: { id: 'eq.true' }, body: { default_locale: 'en', support_phone: null } },
      { method: 'PATCH', path: 'platform_settings', query: { id: 'eq.true' }, body: { free_months: 0 } },
    ])
  })

  it('are not saved for somebody who is no admin', async () => {
    const { client } = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
    await expect(savePlatformSettings(client, { free_months: 0 })).rejects.toMatchObject({ code: 'not_allowed' })
  })
})
