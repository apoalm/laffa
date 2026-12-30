import { type OwnReview, ownReviewsQuery, type ReviewKind } from '@laffa/api'
import { formatShortDay } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Stars } from '@laffa/ui/components/stars'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../lib/use-now'
import { ReplySheet } from './reply-sheet'

function Review({ review, action }: { review: OwnReview; action?: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const id = useId()
  return (
    <article aria-labelledby={id}>
      <Card className="flex flex-col items-start gap-1">
        <div className="flex w-full items-baseline justify-between gap-3">
          <h2 id={id} className="min-w-0 text-body font-extrabold wrap-anywhere">
            <bdi>{review.name}</bdi>
          </h2>
          <time dateTime={review.createdAt} className="shrink-0 text-hint text-muted-foreground">
            {formatShortDay(review.createdAt, now, locale)}
          </time>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          <Stars value={review.stars} label={t('reviews.stars', { count: review.stars })} />
          {review.isHidden && <Badge variant="closed">{t('reviews.hidden')}</Badge>}
        </span>
        {review.comment && (
          <p dir="auto" className="w-full text-small whitespace-pre-line wrap-anywhere">
            {review.comment}
          </p>
        )}
        {review.isHidden && <p className="text-hint text-muted-foreground">{t('reviews.hiddenHint')}</p>}
        {review.reply && (
          <div className="mt-2 w-full rounded-xl bg-background p-3 text-small">
            <h3 className="text-hint font-normal text-muted-foreground">{t('reviews.yourReply')}</h3>
            <p dir="auto" className="whitespace-pre-line wrap-anywhere">
              {review.reply}
            </p>
          </div>
        )}
        {action}
      </Card>
    </article>
  )
}

/** What customers said about a store or a craftsman, for the one it is about. They answer each one once. */
export function ReviewList({ kind, id }: { kind: ReviewKind; id: string }) {
  const { t } = useTranslation()
  const reviews = useInfiniteQuery(ownReviewsQuery(useSupabase(), kind, id))
  const [answering, setAnswering] = useState<OwnReview | null>(null)
  if (!reviews.data) {
    if (!reviews.isError) return <Loading />
    return <LoadFailed error={reviews.error} isRetrying={reviews.isFetching} onRetry={() => void reviews.refetch()} />
  }
  const all = reviews.data.pages.flat()
  if (all.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={Star} title={t('reviews.empty')} description={t('reviews.emptyBody')} />
      </div>
    )
  }
  return (
    <>
      <ul className="flex flex-col gap-3">
        {all.map((review) => (
          <li key={review.id}>
            <Review
              review={review}
              action={
                // Customers do not read a hidden one, so an answer would answer nothing.
                !review.reply &&
                !review.isHidden && (
                  <Button type="button" variant="secondary" onClick={() => setAnswering(review)} className="mt-2 min-h-11 px-5 text-small">
                    {t('reviews.reply')}
                  </Button>
                )
              }
            />
          </li>
        ))}
      </ul>
      {reviews.hasNextPage && (
        <Button variant="outline" block loading={reviews.isFetchingNextPage} onClick={() => void reviews.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
      {answering && <ReplySheet review={answering} onClose={() => setAnswering(null)} />}
    </>
  )
}
