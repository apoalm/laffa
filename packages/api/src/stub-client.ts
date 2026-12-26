import type { Database } from '@laffa/shared'
import { createClient } from '@supabase/supabase-js'

import type { LaffaClient } from './client'

type Call = { method: string; path: string; query: Record<string, string>; body: unknown }
type Reply = { status?: number; body?: unknown; headers?: Record<string, string> }

/**
 * The real supabase-js in front of a network that a test answers. It shows what is really asked of the
 * data API, which a fake of the client could not. `user` is who is signed in on this device.
 */
export function createStubClient(reply: Reply | ((call: Call) => Reply | Promise<Reply>) = {}, user: string | null = 'user-1') {
  const calls: Call[] = []
  const client: LaffaClient = createClient<Database>('https://stub.test', 'key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input))
        const call = {
          method: init?.method ?? 'GET',
          path: url.pathname.replace('/rest/v1/', ''),
          // Two filters on one column are both there, such as "gte.1&lt.9".
          query: Object.fromEntries([...new Set(url.searchParams.keys())].map((key) => [key, url.searchParams.getAll(key).join('&')])),
          body:
            typeof init?.body === 'string'
              ? JSON.parse(init.body)
              : init?.body instanceof FormData
                ? Object.fromEntries(init.body)
                : undefined,
        }
        calls.push(call)
        const { status = 200, body, headers } = await (typeof reply === 'function' ? reply(call) : reply)
        return new Response(body === undefined ? null : JSON.stringify(body), { status, headers })
      },
    },
  })
  // Without a test that wants to hear from it, realtime is a connection that never says a word.
  const channel = { on: () => channel, subscribe: () => channel }
  Object.assign(client, { channel: () => channel, removeChannel: async () => 'ok' })
  const session = user && { user: { id: user }, access_token: 'token' }
  client.auth.getSession = (async () => ({ data: { session }, error: null })) as never
  return { client, calls }
}
