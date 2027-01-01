import { forgetPushDevice, savePushDevice } from '@laffa/api'

import { getBrowserClient } from '../lib/supabase.browser'
import type { Site } from '../site'
import { subscribe } from './device'

// Loaded once it is needed, because it brings all of Supabase.

/** Subscribes this browser if it is not yet, and saves it for this account. */
export async function saveDevice(site: Site, userId: string): Promise<void> {
  const key = site.pushKey()
  if (!key) throw new Error('no key')
  await savePushDevice(getBrowserClient(site.supabase()), userId, await subscribe(key))
}

export const forgetDevice = (site: Site, endpoint: string): Promise<void> => forgetPushDevice(getBrowserClient(site.supabase()), endpoint)
