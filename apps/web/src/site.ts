import type { Site } from '@laffa/web-core/site'

import { pushKey, supabaseConfig } from './env'
import { leaveLogin } from './features/account/account-access'
import { getBootstrap } from './lib/bootstrap.functions'
import { setLocale } from './lib/locale.functions'

export const site: Site = {
  surface: 'customer',
  home: '/',
  supabase: supabaseConfig,
  pushKey,
  // It has no sound. Whoever looks at it sees the page change.
  isHeard: () => true,
  getBootstrap,
  setLocale,
  leaveLogin,
}
