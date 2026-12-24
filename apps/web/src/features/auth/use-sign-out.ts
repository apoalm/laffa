import { createAuthActions } from '@laffa/api'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'

import { bootstrapQuery, refreshBootstrap } from '../../lib/bootstrap-client'
import { getBrowserClient } from '../../lib/supabase.browser'

/**
 * Signs out this device, then shows the page as a guest sees it. Pass `goHome` on a page that says
 * the account cannot be used: without signing out, the account page would keep leading back to it.
 */
export function useSignOut({ goHome = false } = {}) {
  const queryClient = useQueryClient()
  const router = useRouter()

  return useMutation({
    async mutationFn() {
      try {
        await createAuthActions(getBrowserClient()).signOut()
      } catch {
        // The device is signed out even so: only telling the server failed.
      }
      try {
        await refreshBootstrap(queryClient)
      } catch {
        queryClient.setQueryData(
          bootstrapQuery.queryKey,
          (current) => current && { ...current, profile: null, incomplete: true },
        )
      }
      await (goHome ? router.navigate({ to: '/' }) : router.invalidate())
    },
  })
}
