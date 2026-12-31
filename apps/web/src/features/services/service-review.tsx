import { type MyService, MY_ORDERS_KEY, reviewService, serviceActionsQuery } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Stars } from '@laffa/ui/components/stars'
import { StarsInput } from '@laffa/ui/components/stars-input'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { Problem } from '../../components/problem'
import { Reply } from '../feedback/review-item'

/** The stars and the words of a customer until they are sent. The page of the request keeps them while something else is open. */
export function useServiceReview(id: string) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState({ stars: null as number | null, comment: '' })

  async function close() {
    queryClient.setQueryData(serviceActionsQuery(client, id).queryKey, (actions) => actions && { ...actions, canReview: false })
    await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
  }
  const mutation = useMutation({
    async mutationFn(stars: number) {
      try {
        await reviewService(client, { id, stars, comment: draft.comment })
      } catch (error) {
        // The answer to the first press got lost.
        if (!(error instanceof AppError && error.code === 'already_reviewed')) throw error
      }
    },
    onSuccess: close,
    onError(error) {
      if (!(error instanceof AppError && error.code === 'review_closed')) return
      toast.error(t('errors.review_closed'))
      return close()
    },
  })
  return {
    draft,
    change: (next: Partial<typeof draft>) => setDraft((last) => ({ ...last, ...next })),
    send: () => draft.stars !== null && mutation.mutate(draft.stars),
    isPending: mutation.isPending,
    error: mutation.error,
  }
}

function ReviewCard({ title, body, name, children }: { title: string; body?: string; name: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-xl bg-card p-4 text-center shadow-sm">
      <div>
        <h2 id={titleId} className="text-h3">
          {title}
        </h2>
        {body && <p className="text-small text-muted-foreground">{body}</p>}
      </div>
      <p className="text-body font-extrabold wrap-anywhere">
        <bdi>{name}</bdi>
      </p>
      {children}
    </section>
  )
}

/** The stars are the review. Its words come after them, and may stay empty. */
export function RateCraftsman({ name, review }: { name: string; review: ReturnType<typeof useServiceReview> }) {
  const { t } = useTranslation()
  const { draft, change } = review
  return (
    <ReviewCard title={t('review.craftTitle')} body={t('review.craftBody')} name={name}>
      <StarsInput label={name} value={draft.stars} onChange={(stars) => change({ stars })} nameOf={(count) => t('review.star', { count })} />
      {draft.stars !== null && (
        <Textarea
          aria-label={t('review.craftComment')}
          placeholder={t('review.craftComment')}
          maxLength={1000}
          value={draft.comment}
          onChange={(event) => change({ comment: event.target.value })}
          className="text-start"
        />
      )}
      {review.error !== null && !review.isPending && <Problem error={review.error} />}
      <Button type="button" block disabled={draft.stars === null} loading={review.isPending} onClick={review.send}>
        {t('review.send')}
      </Button>
    </ReviewCard>
  )
}

/** What the customer said, and what the craftsman answered. */
export function OwnReview({ name, review }: { name: string; review: NonNullable<MyService['review']> }) {
  const { t } = useTranslation()
  return (
    <ReviewCard title={t('review.thanks')} name={name}>
      <div className="flex justify-center">
        <Stars size="default" value={review.stars} label={t('review.star', { count: review.stars })} />
      </div>
      {review.comment && (
        <OwnText lines="all" className="text-start">
          {review.comment}
        </OwnText>
      )}
      {review.reply && <Reply title={t('review.craftReply')}>{review.reply}</Reply>}
    </ReviewCard>
  )
}
