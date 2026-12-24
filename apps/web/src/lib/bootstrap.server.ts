import { fetchPublicSettings, fetchSessionProfile } from '@laffa/api'
import { getCookie, setResponseHeader } from '@tanstack/react-start/server'

import { readEnv } from '../env'
import { type Bootstrap, loadBootstrap } from './bootstrap'
import { LOCALE_COOKIE } from './locale'
import { createPublicClient, createRequestClient, getUserId } from './supabase.server'

export function readBootstrap(): Promise<Bootstrap> {
  // Every page is rendered for one visitor: a shared cache must never keep it.
  setResponseHeader('Cache-Control', 'private, no-store')
  // A missing value must fail here. Below, it would look like an outage.
  readEnv()

  return loadBootstrap({
    cookieLocale: getCookie(LOCALE_COOKIE) ?? null,
    getSettings: (signal) => fetchPublicSettings(createPublicClient(signal)),
    async getProfile(signal) {
      const client = createRequestClient(signal)
      const userId = await getUserId(client)
      return userId ? fetchSessionProfile(client, userId) : null
    },
  })
}
