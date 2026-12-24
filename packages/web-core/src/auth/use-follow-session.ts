import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

import { useSite } from '../site'

/** Keeps this tab in step with the others. Loaded after the page, because it brings all of Supabase. */
export function useFollowSession() {
  const queryClient = useQueryClient()
  const router = useRouter()
  const site = useSite()

  useEffect(() => {
    let stop: (() => void) | undefined
    let left = false
    void import('./session').then(({ followSession }) => {
      if (!left) stop = followSession(router, queryClient, site)
    })
    return () => {
      left = true
      stop?.()
    }
  }, [router, queryClient, site])
}
