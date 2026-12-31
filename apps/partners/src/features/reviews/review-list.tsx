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

function Review({ review, replyTitle, action }: { review: OwnReview; replyTitle: string; action: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const id = useId()
  return (
    <article aria-labelledby={id}>
      {/* It may stand on a card already. */}
      <Card className="flex flex-col items-start gap-1 border">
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
          <p className="w-full text-small whitespace-pre-line wrap-anywhere">
            <bdi>{review.comment}</bdi>
          </p>
        )}
        {review.isHidden && <p className="text-hint text-muted-foreground">{t('reviews.hiddenHint')}</p>}
        {review.reply && (
          <div className="mt-2 w-full rounded-xl bg-background p-3 text-small">
            <h3 className="text-hint font-normal text-muted-foreground">{replyTitle}</h3>
            <p className="whitespace-pre-line wrap-anywhere">
              <bdi>{review.reply}</bdi>
            </p>
          </div>
        )}
        {action}
      </Card>
    </article>
  )
}

type ReviewListProps = {
  kind: ReviewKind
  /** Of the store or of the craftsman. */
  id: string
  replyTitle: string
  /** What the reader can do about one. */
  actionOf(review: OwnReview): ReactNode
  /** While there is none. */
  emptyBody?: string
}

/** What customers said about a store or a craftsman, also what Laffa hid from others. */
export function ReviewList({ kind, id, replyTitle, actionOf, emptyBody }: ReviewListProps) {
  const { t } = useTranslation()
  const reviews = useInfiniteQuery(ownReviewsQuery(useSupabase(), kind, id))
  if (!reviews.data) {
    if (!reviews.isError) return <Loading />
    return <LoadFailed error={reviews.error} isRetrying={reviews.isFetching} onRetry={() => void reviews.refetch()} />
  }
  const all = reviews.data.pages.flat()
  if (all.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={Star} title={t('reviews.empty')} description={emptyBody} />
      </div>
    )
  }
  return (
    <>
      <ul className="flex flex-col gap-3">
        {all.map((review) => (
          <li key={review.id}>
            <Review review={review} replyTitle={replyTitle} action={actionOf(review)} />
          </li>
        ))}
      </ul>
      {reviews.hasNextPage && (
        <Button variant="outline" block loading={reviews.isFetchingNextPage} onClick={() => void reviews.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </>
  )
}

/** The same for the one it is about. They answer each one once. */
export function OwnReviews({ kind, id }: Pick<ReviewListProps, 'kind' | 'id'>) {
  const { t } = useTranslation()
  const [answering, setAnswering] = useState<OwnReview | null>(null)
  return (
    <>
      <ReviewList
        kind={kind}
        id={id}
        replyTitle={t('reviews.yourReply')}
        emptyBody={t('reviews.emptyBody')}
        actionOf={(review) =>
          // Customers do not read a hidden one, so an answer would answer nothing.
          !review.reply &&
          !review.isHidden && (
            <Button type="button" variant="secondary" onClick={() => setAnswering(review)} className="mt-2 min-h-11 px-5 text-small">
              {t('reviews.reply')}
            </Button>
          )
        }
      />
      {answering && <ReplySheet review={answering} onClose={() => setAnswering(null)} />}
    </>
  )
}
