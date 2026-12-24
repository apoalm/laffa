import { fetchPublicSettings, fetchSessionProfile } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { getCookie, setResponseHeader } from '@tanstack/react-start/server'

import { type Bootstrap, loadBootstrap } from '../lib/bootstrap'
import { LOCALE_COOKIE } from '../lib/locale'
import type { SupabaseConfig } from '../lib/supabase-config'
import { createPublicClient, createRequestClient, deleteSession, getUserId } from './supabase.server'

export function readBootstrap(getConfig: () => SupabaseConfig): Promise<Bootstrap> {
  // Every page is rendered for one visitor: a shared cache must never keep it.
  setResponseHeader('Cache-Control', 'private, no-store')
  // A missing value must fail here. Below, it would look like an outage.
  const config = getConfig()

  return loadBootstrap({
    cookieLocale: getCookie(LOCALE_COOKIE) ?? null,
    getSettings: (signal) => fetchPublicSettings(createPublicClient(config, signal)),
    async getProfile(signal) {
      const client = createRequestClient(config, signal)
      const userId = await getUserId(client).catch((error: unknown) => {
        // Any other error may pass, and the session with it is still good.
        if (!(error instanceof AppError) || error.code !== 'not_authenticated') throw error
        deleteSession(config)
        return null
      })
      return userId ? fetchSessionProfile(client, userId) : null
    },
  })
}
