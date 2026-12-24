import { fetchPublicSettings, fetchSessionProfile } from '@laffa/api'
import { queryOptions } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { getCookie, setResponseHeader } from '@tanstack/react-start/server'

import { loadBootstrap } from './bootstrap'
import { LOCALE_COOKIE } from './locale'
import { createRequestClient, getUserId } from './supabase.server'

const getBootstrap = createServerFn({ method: 'GET' }).handler(() => {
  // Every page is rendered for one visitor: a shared cache must never keep it.
  setResponseHeader('Cache-Control', 'private, no-store')

  const client = createRequestClient()
  return loadBootstrap({
    cookieLocale: getCookie(LOCALE_COOKIE) ?? null,
    getSettings: () => fetchPublicSettings(client),
    async getProfile() {
      const userId = await getUserId(client)
      return userId ? fetchSessionProfile(client, userId) : null
    },
  })
})

/** Fetched once by the server and kept in the browser. After a sign-in or sign-out, fetch it again. */
export const bootstrapQuery = queryOptions({
  queryKey: ['bootstrap'],
  queryFn: () => getBootstrap(),
  staleTime: Infinity,
  gcTime: Infinity,
})
