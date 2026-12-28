import type { Database, Locale } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne } from './client'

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

export type PlatformSettings = Omit<Database['public']['Tables']['platform_settings']['Row'], 'id' | 'updated_at' | 'quote_minutes'>

/** The numbers that only admins see. */
export function platformSettingsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: ['platform-settings'],
    async queryFn(): Promise<PlatformSettings> {
      const { data } = await send(
        client
          .from('platform_settings')
          .select(
            `default_commission_bps, driver_fee_cents, subscription_cents, free_months, merchant_response_minutes,
             driver_accept_minutes, craftsman_accept_minutes, complaint_hours, review_days, failed_orders_alert,
             instapay_address, vodafone_cash_number`,
          )
          .single(),
      )
      return data
    },
  })
}

// Both tables have one row.

export async function saveGeneralSettings(
  client: LaffaClient,
  settings: { default_locale: Locale; support_phone: string | null },
): Promise<void> {
  await sendOne(client.from('app_settings').update(settings).eq('id', true).select('id').single())
}

export async function savePlatformSettings(client: LaffaClient, settings: Partial<PlatformSettings>): Promise<void> {
  await sendOne(client.from('platform_settings').update(settings).eq('id', true).select('id').single())
}
