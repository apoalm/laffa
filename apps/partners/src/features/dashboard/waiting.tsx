import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { refreshBootstrap } from '@laffa/web-core/lib/bootstrap-client'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

type Reading = { error: Error | null; isFetching: boolean; refetch(): unknown }

/** In the place of a dashboard until what it cannot do without is read, or why it could not be. */
export function WaitingPage({ readings = [] }: { readings?: readonly Reading[] }) {
  const error = readings.find((reading) => reading.error)?.error
  return (
    <main className="mx-auto w-full max-w-phone p-5 lg:max-w-none lg:p-6">
      {error ? (
        <LoadFailed
          error={error}
          isRetrying={readings.some(({ isFetching }) => isFetching)}
          onRetry={() => readings.forEach((reading) => void reading.refetch())}
        />
      ) : (
        <Loading />
      )}
    </main>
  )
}

/** Leaves a dashboard whose account was suspended while it was open. The page data knows which page is right now. */
export function useLeaveIf(isOut: boolean) {
  const queryClient = useQueryClient()
  const router = useRouter()
  useEffect(() => {
    if (isOut) void refreshBootstrap(queryClient).then(() => router.invalidate())
  }, [isOut, queryClient, router])
}
