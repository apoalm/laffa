import { forgetPushDevice, type LaffaClient, type PushDevice, savePushDevice } from '@laffa/api'

import { getBrowserClient } from '../lib/supabase.browser'
import type { Site } from '../site'

// Loaded once it is needed, because it brings all of Supabase.

const clientOf = (site: Pick<Site, 'supabase'>) => getBrowserClient(site.supabase())

/** Who is signed in on this device now, as the browser keeps it. A tab that was asleep may not have heard of them yet. */
export async function storedUser(client: LaffaClient): Promise<string | null> {
  const { data } = await client.auth.getSession()
  return data.session?.user.id ?? null
}

export const storedUserOf = (site: Site) => storedUser(clientOf(site))
export const saveDevice = (site: Site, userId: string, device: PushDevice): Promise<void> => savePushDevice(clientOf(site), userId, device)
export const forgetDevice = (site: Site, endpoint: string): Promise<void> => forgetPushDevice(clientOf(site), endpoint)
