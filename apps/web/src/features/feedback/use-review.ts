import { MY_ORDERS_KEY, orderActionsQuery, reviewOrder } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const EMPTY = { storeStars: null as number | null, driverStars: null as number | null, comment: '' }

/** The stars and the words of a customer until they are sent. The page of an order keeps them while its form for problems is open. */
export function useReview(orderId: string) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(EMPTY)

  async function close() {
    queryClient.setQueryData(orderActionsQuery(client, orderId).queryKey, (actions) => actions && { ...actions, canReview: false })
    await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
  }
  const mutation = useMutation({
    async mutationFn(storeStars: number) {
      try {
        await reviewOrder(client, { orderId, storeStars, driverStars: draft.driverStars, comment: draft.comment })
      } catch (error) {
        // The answer to the first press got lost.
        if (!(error instanceof AppError && error.code === 'already_reviewed')) throw error
      }
    },
    onSuccess() {
      toast.success(t('review.thanks'))
      return close()
    },
    onError(error) {
      if (!(error instanceof AppError && error.code === 'review_closed')) return
      toast.error(t('errors.review_closed'))
      return close()
    },
  })
  return {
    draft,
    change: (next: Partial<typeof EMPTY>) => setDraft((last) => ({ ...last, ...next })),
    send: () => draft.storeStars !== null && mutation.mutate(draft.storeStars),
    isPending: mutation.isPending,
    error: mutation.error,
  }
}

export type Review = ReturnType<typeof useReview>
