import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'

import { useSite } from '../site'
import { signOutThisDevice } from './session'

/**
 * Signs out this device, then shows the page as a guest sees it. Pass `goHome` on a page that says
 * the account cannot be used: without signing out, the site would keep leading back to it.
 */
export function useSignOut({ goHome = false } = {}) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const site = useSite()

  return useMutation({
    async mutationFn() {
      await signOutThisDevice(queryClient, site)
      // Whoever wants to keep something has to be asked before: there is no session to save it with any more.
      await (goHome ? router.navigate({ to: site.home, ignoreBlocker: true }) : router.invalidate())
    },
  })
}
