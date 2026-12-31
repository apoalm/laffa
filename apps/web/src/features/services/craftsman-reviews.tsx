import { craftReviewsQuery, type MyService } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ReviewItem } from '../feedback/review-item'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { CraftsmanCard } from './craftsman-card'

type CraftsmanReviewsProps = { service: MyService; craftsman: NonNullable<MyService['craftsman']>; onClose(): void }

/** What others said about the craftsman who took the request. Nobody else gets to read it. */
export function CraftsmanReviews({ service, craftsman, onClose }: CraftsmanReviewsProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const reviews = useInfiniteQuery(craftReviewsQuery(useSupabase(), craftsman.id))
  const all = reviews.data?.pages.flat() ?? []
  return (
    <ShopShell header={<TitleBar hasBack onBack={onClose} title={t('review.list')} subtitle={nameIn(locale, service.trade)} />} hasNav={false} hasCart={false} className="max-w-160">
      <div className="flex flex-col gap-3">
        <CraftsmanCard service={service} craftsman={{ ...craftsman, phone: null }} />
        {reviews.isPending && <Loading />}
        {reviews.isError && all.length === 0 && <LoadFailed error={reviews.error} isRetrying={reviews.isFetching} onRetry={() => void reviews.refetch()} />}
        {reviews.isSuccess && all.length === 0 && <EmptyState icon={Star} title={t('store.noReviews')} />}
        {all.length > 0 && (
          <div className="divide-y divide-sand-200 rounded-xl bg-card px-4 shadow-sm">
            {all.map((review) => (
              <ReviewItem key={review.id} review={review} replyTitle={t('review.craftReply')} />
            ))}
          </div>
        )}
        {reviews.hasNextPage && (
          <Button type="button" variant="secondary" block loading={reviews.isFetchingNextPage} onClick={() => void reviews.fetchNextPage()}>
            {t('common.loadMore')}
          </Button>
        )}
      </div>
    </ShopShell>
  )
}
