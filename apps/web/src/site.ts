import type { Site } from '@laffa/web-core/site'

import { pushKey, supabaseConfig } from './env'
import { leaveLogin } from './features/account/account-access'
import { getBootstrap } from './lib/bootstrap.functions'
import { isShownOn } from './lib/is-shown-on'
import { setLocale } from './lib/locale.functions'

export const site: Site = {
  surface: 'customer',
  home: '/',
  supabase: supabaseConfig,
  pushKey,
  isKnown: (tag) => isShownOn(window.location.pathname, tag),
  getBootstrap,
  setLocale,
  leaveLogin,
}
