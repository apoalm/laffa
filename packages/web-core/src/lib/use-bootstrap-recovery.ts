import { useQueryClient } from '@tanstack/react-query'
import { useRouter, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'

import { recoverBootstrap } from './bootstrap-client'

/**
 * While a part of the page data is missing, asks again in the background: once after the page starts, and
 * on each navigation. The page changes only if the answer brings something new.
 */
export function useBootstrapRecovery() {
  const queryClient = useQueryClient()
  const router = useRouter()
  const href = useRouterState({ select: (state) => state.location.href })

  useEffect(() => {
    void recoverBootstrap(queryClient).then((changed) => (changed ? router.invalidate() : undefined))
  }, [queryClient, router, href])
}
