import { createClient } from '@supabase/supabase-js'

import type { Database } from '../../../packages/shared/src/database.types.ts'
import { hasSession } from './claims.ts'

/** Reads a secret, and names a missing one without printing any value. */
export function env(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`The secret ${name} is not set`)
  return value
}

// Supabase gives every function its keys as {"default": "sb_..."}.
const defaultKey = (name: string) => (JSON.parse(env(name)) as { default: string }).default

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }

/** A client with the rights of the user who sent the request, or null without a valid session. */
export async function userClient(request: Request) {
  const authorization = request.headers.get('authorization') ?? ''
  const token = authorization.replace(/^Bearer /i, '')
  const client = createClient<Database>(env('SUPABASE_URL'), defaultKey('SUPABASE_PUBLISHABLE_KEYS'), {
    ...options,
    global: { headers: { Authorization: authorization } },
  })
  if (!token) return null
  return hasSession(await client.auth.getClaims(token)) ? client : null
}

/** Bypasses RLS. Only for the functions that service_role alone may call. */
export const adminClient = () =>
  createClient<Database>(env('SUPABASE_URL'), defaultKey('SUPABASE_SECRET_KEYS'), options)
