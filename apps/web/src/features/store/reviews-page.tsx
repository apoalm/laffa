import { type StoreReview, storeQuery, storeReviewsQuery } from '@laffa/api'
import { formatDate, timeAgo } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Stars } from '@laffa/ui/components/stars'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { ownName } from '../../lib/names'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'
import { StoreGone } from './store-page'

function Review({ review }: { review: StoreReview }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const ago = timeAgo(review.createdAt, useNow())
  return (
    <article aria-labelledby={id} className="flex flex-col items-start gap-1 py-4">
      <div className="flex w-full items-baseline justify-between gap-3">
        <h2 id={id} className="text-body font-extrabold">
          <bdi>{review.name}</bdi>
        </h2>
        <time dateTime={review.createdAt} className="shrink-0 text-hint text-muted-foreground">
          {ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDate(review.createdAt, locale)}
        </time>
      </div>
      <Stars value={review.stars} label={t('review.star', { count: review.stars })} />
      {review.comment && (
        <OwnText lines="all" className="text-small">
          {review.comment}
        </OwnText>
      )}
      {review.reply && (
        <div className="mt-2 w-full rounded-xl bg-background p-3 text-small">
          <h3 className="text-hint font-extrabold">{t('review.reply')}</h3>
          <OwnText lines="all">{review.reply}</OwnText>
        </div>
      )}
    </article>
  )
}

export function ReviewsPage({ id }: { id: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = usePublicClient()
  const { data: store } = useQuery(storeQuery(client, id))
  const reviews = useInfiniteQuery(storeReviewsQuery(client, id))
  if (store === null) return <StoreGone />
  const all = reviews.data?.pages.flat() ?? []
  return (
    <ShopShell
      header={<TitleBar hasBack title={t('review.list')} subtitle={store && ownName(locale, store)} />}
      hasNav={false}
      className="max-w-160"
    >
      {reviews.isPending && <Loading />}
      {reviews.isError && all.length === 0 && (
        <LoadFailed error={reviews.error} isRetrying={reviews.isFetching} onRetry={() => void reviews.refetch()} />
      )}
      {reviews.isSuccess && all.length === 0 && <EmptyState icon={Star} title={t('store.noReviews')} />}
      {all.length > 0 && (
        <div className="rounded-2xl bg-card p-4 shadow-sm">
          {store?.rating != null && (
            <div className="flex items-center gap-3 rounded-xl bg-background px-5 py-3">
              <span aria-hidden className="text-h1">
                {store.rating.toFixed(1)}
              </span>
              <span>
                <Stars size="default" value={store.rating} label={t('review.average', { rating: store.rating.toFixed(1) })} />
                <span className="block text-small text-muted-foreground">{t('store.reviewCount', { count: store.ratingCount })}</span>
              </span>
            </div>
          )}
          <div className="divide-y divide-sand-200">
            {all.map((review) => (
              <Review key={review.id} review={review} />
            ))}
          </div>
          {reviews.hasNextPage && (
            <Button type="button" variant="secondary" block loading={reviews.isFetchingNextPage} onClick={() => void reviews.fetchNextPage()}>
              {t('common.loadMore')}
            </Button>
          )}
        </div>
      )}
    </ShopShell>
  )
}
