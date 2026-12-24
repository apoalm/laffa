import { createClient } from '@supabase/supabase-js'

import type { Database } from '../../../packages/shared/src/database.types.ts'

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
  const { data, error } = await client.auth.getClaims(token)
  return error || !data?.claims.sub ? null : client
}

/** Bypasses RLS. Only for confirm_media. */
export const adminClient = () =>
  createClient<Database>(env('SUPABASE_URL'), defaultKey('SUPABASE_SECRET_KEYS'), options)
