import type { Site } from '@laffa/web-core/site'

import { pushKey, supabaseConfig } from './env'
import { isSoundOn } from './features/dashboard/sound-on'
import { getBootstrap } from './lib/bootstrap.functions'
import { leaveLogin } from './lib/guard'
import { setLocale } from './lib/locale.functions'

export const site: Site = {
  surface: 'partners',
  // Guests have no other page here, and it leads everybody else to theirs.
  home: '/login',
  supabase: supabaseConfig,
  pushKey,
  // They hear it. Without the sound a notification has to do.
  isKnown: isSoundOn,
  getBootstrap,
  setLocale,
  leaveLogin,
}
