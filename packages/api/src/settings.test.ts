import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { createFakeClient } from './fake-client'
import { publicSettingsQuery } from './settings'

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
