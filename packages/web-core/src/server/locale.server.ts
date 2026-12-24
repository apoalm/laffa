import { updateProfileLocale } from '@laffa/api'
import type { Locale } from '@laffa/shared'
import { setCookie } from '@tanstack/react-start/server'

import { LOCALE_COOKIE, saveLocale } from '../lib/locale'
import type { SupabaseConfig } from '../lib/supabase-config'
import { createRequestClient, getUserId } from './supabase.server'

const ONE_YEAR = 60 * 60 * 24 * 365

/** Call it only when the visitor picks a language, so the admin's default still reaches the others. */
export const saveVisitorLocale = (config: SupabaseConfig, locale: Locale) =>
  saveLocale(locale, {
    writeCookie: (chosen) => setCookie(LOCALE_COOKIE, chosen, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' }),
    async updateProfile(chosen, signal) {
      const client = createRequestClient(config, signal)
      const userId = await getUserId(client)
      if (userId) await updateProfileLocale(client, userId, chosen)
    },
  })
