import { toCodeError } from '../_shared/http.ts'
import { adminClient, env } from '../_shared/supabase.ts'
import { handlePush, type PushRow } from './handler.ts'

// private.start_push() calls it when something happened, and again a minute later if that call got lost.
Deno.serve((request) =>
  handlePush(request, {
    secret: env('PUSH_SECRET'),
    keys: { publicKey: env('PUSH_PUBLIC_KEY'), privateKey: env('PUSH_PRIVATE_KEY'), contact: env('PUSH_CONTACT') },
    async take() {
      // The data API cuts an answer after 1000 rows, and one message may be for many devices.
      const { data, error } = await adminClient().rpc('take_push_messages', { p_limit: 20 })
      if (error) throw toCodeError(error)
      return data as PushRow[]
    },
    async forget(deviceIds) {
      const { error } = await adminClient().rpc('forget_push_devices', { p_ids: deviceIds })
      if (error) throw toCodeError(error)
    },
    fetcher: fetch,
    now: Date.now,
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }),
)
