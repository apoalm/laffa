import type { Locale, SessionProfile, Surface } from '@laffa/shared'
import type { QueryClient } from '@tanstack/react-query'
import { type AnyRedirect, useRouter } from '@tanstack/react-router'

import type { Bootstrap } from './lib/bootstrap'
import type { SupabaseConfig } from './lib/supabase-config'

/** What differs between the customer site and the partners site. Each one gives its own to its router. */
export type Site = {
  surface: Surface
  /** Where somebody goes who has left a page about an account, or is lost. */
  home: string
  /** Called when a value is first needed, so the build and the tests run without any. */
  supabase(): SupabaseConfig
  /** Who the devices subscribe to, or undefined if this site offers no notifications. */
  pushKey(): string | undefined
  /** Whether somebody who looks at this page knows already what a notification with this tag says. */
  isKnown(tag: unknown): boolean
  // Server functions, which are compiled in the app.
  getBootstrap(options: { signal: AbortSignal }): Promise<Bootstrap>
  setLocale(options: { data: Locale; signal: AbortSignal }): Promise<void>
  /**
   * Where the sign-in page sends somebody with a finished account. `href` is the page of this site they
   * wanted, or "/".
   */
  leaveLogin(profile: SessionProfile, href: string): AnyRedirect
}

export type RouterContext = { queryClient: QueryClient; site: Site }

export function useSite(): Site {
  const { site } = useRouter().options.context as RouterContext
  return site
}
