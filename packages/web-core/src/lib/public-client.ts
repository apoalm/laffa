import type { LaffaClient } from '@laffa/api'
import type { Database } from '@laffa/shared'
import { createClient } from '@supabase/supabase-js'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { useState } from 'react'

import { useSite } from '../site'
import { limitedFetch } from './limited-fetch'
import { errorCodes } from './log'
import type { SupabaseConfig } from './supabase-config'

/** The server has the page ready by then, with or without what it asked for. */
const SERVER_MS = 4_000

const isServer = () => typeof window === 'undefined'

const serverFetch: typeof fetch = (input, init) => {
  const limit = new AbortController()
  const timer = setTimeout(() => limit.abort(), SERVER_MS)
  const signal = init?.signal ? AbortSignal.any([init.signal, limit.signal]) : limit.signal
  return fetch(input, { ...init, signal }).finally(() => clearTimeout(timer))
}

const create = (config: SupabaseConfig, options: { fetch: typeof fetch; retry: boolean }): LaffaClient =>
  createClient<Database>(config.url, config.publishableKey, {
    // Its own key, or it would find the session of the visitor.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'laffa-public' },
    global: { fetch: options.fetch },
    db: { retry: options.retry },
  })

let browserClient: LaffaClient | undefined

/**
 * Reads what a guest may read, whoever is signed in. So the server and the browser get the same page, and a
 * merchant or an admin sees the site as customers do.
 */
export function getPublicClient(config: SupabaseConfig): LaffaClient {
  if (isServer()) return create(config, { fetch: serverFetch, retry: false })
  return (browserClient ??= create(config, { fetch: limitedFetch, retry: true }))
}

export function usePublicClient(): LaffaClient {
  const site = useSite()
  const [client] = useState(() => getPublicClient(site.supabase()))
  return client
}

type PageQuery = { queryKey: QueryKey; initialPageParam?: unknown }

/**
 * Call it in the loader of a page. The server waits for the queries, but not for long, and a page never fails
 * for them: the browser asks for what is missing. In the browser the page opens at once and fills up.
 */
export async function prefetchPage(queryClient: QueryClient, queries: readonly PageQuery[]): Promise<void> {
  const running = queries.map((query) =>
    // The queries come from queryOptions(), which checked their types.
    'initialPageParam' in query ? queryClient.prefetchInfiniteQuery(query as never) : queryClient.prefetchQuery(query as never),
  )
  if (!isServer()) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([Promise.all(running), new Promise((resolve) => (timer = setTimeout(resolve, SERVER_MS)))])
  clearTimeout(timer)
  // Errors and open requests would go to the browser too, and it would wait for them.
  for (const { queryKey } of queries) {
    const state = queryClient.getQueryState(queryKey)
    if (!state || state.data !== undefined) continue
    console.error('[page data] failed:', state.error ? errorCodes(state.error) : `timeout after ${SERVER_MS} ms`)
    queryClient.removeQueries({ queryKey, exact: true })
  }
}
