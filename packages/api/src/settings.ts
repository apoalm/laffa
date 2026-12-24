import type { Locale } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'

export type PublicSettings = { defaultLocale: Locale; supportPhone: string | null }

/** Reads the settings every visitor may read. */
export async function fetchPublicSettings(client: LaffaClient): Promise<PublicSettings> {
  const { data } = await send(
    client.from('app_settings').select('default_locale, support_phone').single(),
  )
  return { defaultLocale: data.default_locale, supportPhone: data.support_phone }
}

export function publicSettingsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: ['public-settings'],
    queryFn: () => fetchPublicSettings(client),
  })
}
