import type { Locale } from '@laffa/shared'
import { type QueryClient, queryOptions } from '@tanstack/react-query'

import { mergeBootstrap } from './bootstrap'
import { getBootstrap } from './bootstrap.functions'

const BOOTSTRAP_KEY = ['bootstrap']

/** Fetched once by the server and kept in the browser. */
export const bootstrapQuery = queryOptions({
  queryKey: BOOTSTRAP_KEY,
  queryFn: () => getBootstrap(),
  staleTime: Infinity,
  gcTime: Infinity,
})

/** Asks a second time without touching the page data. The key starts with BOOTSTRAP_KEY, to be cancelled with it. */
const recoveryQuery = queryOptions({
  queryKey: [...BOOTSTRAP_KEY, 'recovery'],
  queryFn: () => getBootstrap(),
  staleTime: 0,
  gcTime: 0,
})

/** Call it after a sign-in or a sign-out. An answer that is still on its way belongs to the old session. */
export async function refreshBootstrap(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: BOOTSTRAP_KEY })
  return queryClient.fetchQuery({ ...bootstrapQuery, staleTime: 0 })
}

/** Call it once the choice is saved. An answer that is still on its way has the old language. */
export async function changeCachedLocale(queryClient: QueryClient, locale: Locale) {
  await queryClient.cancelQueries({ queryKey: BOOTSTRAP_KEY })
  queryClient.setQueryData(bootstrapQuery.queryKey, (current) => current && { ...current, locale })
}

/** Asks once more for page data that came incomplete. Never rejects. True if the page must change. */
export async function recoverBootstrap(queryClient: QueryClient): Promise<boolean> {
  const read = () => queryClient.getQueryData(bootstrapQuery.queryKey)
  if (!read()?.incomplete) return false
  try {
    const next = await queryClient.fetchQuery(recoveryQuery)
    const current = read()
    if (!current?.incomplete) return false
    // Equal parts keep their identity in the cache, so a profile that did not change compares equal.
    queryClient.setQueryData(bootstrapQuery.queryKey, mergeBootstrap(current, next))
    const merged = read()
    return (['locale', 'supportPhone', 'profile'] as const).some((part) => merged?.[part] !== current[part])
  } catch {
    // Still down, or cancelled by a newer answer. The next navigation asks again.
    return false
  }
}
