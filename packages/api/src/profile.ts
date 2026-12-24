import type { Locale, SessionProfile } from '@laffa/shared'

import { type LaffaClient, send } from './client'

/** Reads the profiles table only: user metadata is writable by the user, so it is never trusted. */
export async function fetchSessionProfile(
  client: LaffaClient,
  userId: string,
): Promise<SessionProfile | null> {
  const { data } = await send(
    client
      .from('profiles')
      .select('id, role, status, full_name, phone, locale, invite_code')
      .eq('id', userId)
      .maybeSingle(),
  )
  if (!data) return null
  return {
    id: data.id,
    role: data.role,
    status: data.status,
    fullName: data.full_name,
    phone: data.phone,
    locale: data.locale,
    inviteCode: data.invite_code,
  }
}

export async function updateProfileLocale(
  client: LaffaClient,
  userId: string,
  locale: Locale,
): Promise<void> {
  await send(client.from('profiles').update({ locale }).eq('id', userId))
}
