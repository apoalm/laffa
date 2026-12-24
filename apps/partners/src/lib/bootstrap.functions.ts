import { readBootstrap } from '@laffa/web-core/server'
import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'

import { supabaseConfig } from '../env'

export const getBootstrap = createServerFn({ method: 'GET' }).handler(() => {
  // Every page and redirect starts here. A start.ts would do it too, but it turns off the protection
  // that TanStack Start gives server functions against calls from other sites.
  setResponseHeader('X-Robots-Tag', 'noindex, nofollow')
  return readBootstrap(supabaseConfig)
})
