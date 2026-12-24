import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'

import { signOutThisDevice } from './session'

/**
 * Signs out this device, then shows the page as a guest sees it. Pass `goHome` on a page that says
 * the account cannot be used: without signing out, the account page would keep leading back to it.
 */
export function useSignOut({ goHome = false } = {}) {
  const queryClient = useQueryClient()
  const router = useRouter()

  return useMutation({
    async mutationFn() {
      await signOutThisDevice(queryClient)
      await (goHome ? router.navigate({ to: '/' }) : router.invalidate())
    },
  })
}
