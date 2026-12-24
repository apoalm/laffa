import type { Locale } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'

/** The settings every visitor may read. */
export function publicSettingsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: ['public-settings'],
    async queryFn(): Promise<{ defaultLocale: Locale; supportPhone: string | null }> {
      const { data } = await send(
        client.from('app_settings').select('default_locale, support_phone').single(),
      )
      return { defaultLocale: data.default_locale, supportPhone: data.support_phone }
    },
  })
}
