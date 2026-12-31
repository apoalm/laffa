import { ADDRESSES_KEY, isServiceOpen, MY_ORDERS_KEY, myOrderQuery, PLACES_KEY, requestService, SHOP_KEY } from '@laffa/api'
import { AppError, type AppErrorCode, type ServiceRequestValues } from '@laffa/shared'
import { newId } from '@laffa/web-core/lib/new-id'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import { attemptDraft } from './service-draft'

export const STEPS = [1, 2, 3, 4] as const
export type Step = (typeof STEPS)[number]

/** Where something can be done about it. The rest is said beside the button that sends. */
const STEP_OF: Partial<Record<AppErrorCode, Step>> = {
  trade_not_available: 1, description_invalid: 2, contact_not_allowed: 2, too_many_photos: 2, media_not_found: 2, media_not_allowed: 2,
  address_not_found: 2, zone_not_available: 2, choice_required: 3, time_passed: 3,
}

type Options = { userId: string | null; onSent(id: string): void; /** The step where it can be put right. */ onRefused(step: Step): void }

/** Sends a request for a craftsman. After an answer that got lost, the same content again is not another request. */
export function useRequest({ userId, onSent, onRefused }: Options) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  // Also here, as storage can be blocked.
  const last = useRef<{ content: string; id: string }>(undefined)
  const isRunning = useRef(false)

  function remember(attempt: { content: string; id: string }) {
    last.current = attempt
    // Before it is sent: the phone may close the page while it waits.
    attemptDraft.save(userId, attempt)
    return attempt.id
  }

  async function sendOnce(request: ServiceRequestValues): Promise<string> {
    const content = JSON.stringify(request)
    const known = last.current ?? attemptDraft.read(userId)
    const isAgain = known?.content === content
    const id = await requestService(client, remember(isAgain ? known : { content, id: newId() }), request)
    if (!isAgain) return id
    // The first one had arrived. If it is over by now, such as by their own hand, they mean another one.
    const found = await queryClient.fetchQuery({ ...myOrderQuery(client, id), staleTime: 0 }).catch(() => null)
    if (found?.kind !== 'service' || isServiceOpen(found.status)) return id
    return requestService(client, remember({ content, id: newId() }), request)
  }

  const mutation = useMutation({
    mutationFn: sendOnce,
    onSuccess(id) {
      attemptDraft.clear()
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      onSent(id)
    },
    // The button waits for these, so that the page already says what is wrong.
    async onError(error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      const old: (readonly unknown[])[] = []
      if (code === 'trade_not_available') old.push([...SHOP_KEY, 'trades'])
      if (code === 'address_not_found' || code === 'zone_not_available') old.push(ADDRESSES_KEY, PLACES_KEY)
      await Promise.all(old.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      onRefused(STEP_OF[code] ?? 4)
    },
    onSettled: () => void (isRunning.current = false),
  })

  return {
    send(request: ServiceRequestValues) {
      // Two presses in one moment are one.
      if (isRunning.current) return
      isRunning.current = true
      mutation.mutate(request)
    },
    isPending: mutation.isPending,
    /**
     * What was wrong with this very request, and null once something in it is another. An address that is gone leaves a
     * request without one, which is null, until they have another.
     */
    refusalOf(request: ServiceRequestValues | null): { code: AppErrorCode; step: Step } | null {
      if (!mutation.isError || mutation.isPending) return null
      const code = mutation.error instanceof AppError ? mutation.error.code : 'unknown'
      const isPlaceGone = request === null && (code === 'address_not_found' || code === 'zone_not_available')
      if (!isPlaceGone && JSON.stringify(mutation.variables) !== JSON.stringify(request)) return null
      return { code, step: STEP_OF[code] ?? 4 }
    },
  }
}
