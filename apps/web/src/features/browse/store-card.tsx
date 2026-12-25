import { hasOffer, type Section, statusOf, type StoreSummary } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { ownDescription, ownName } from '../../lib/names'
import { ClosedLine, Rating, StoreCover, StoreLogo } from './store-look'

const CARD = 'relative flex h-full flex-col overflow-hidden rounded-xl bg-card shadow-sm'

export function StoreCard({ store, section, now }: { store: StoreSummary; section: Section | undefined; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const status = statusOf(store, now)
  const isOpen = status.state === 'open'
  const description = ownDescription(locale, store)
  return (
    <Link
      to="/stores/$storeId"
      params={{ storeId: store.id }}
      className={cn(CARD, 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring')}
    >
      <StoreCover store={store} section={section} dim={!isOpen} className="aspect-16/7" />
      <span className="absolute end-3 top-3 flex gap-1">
        {!isOpen && <Badge variant={status.state}>{t(status.state === 'paused' ? 'store.paused' : 'store.closed')}</Badge>}
        {isOpen && hasOffer(store, now) && (
          <Badge variant="solid">
            <Tag aria-hidden />
            {t('store.offer')}
          </Badge>
        )}
      </span>
      <span className="flex flex-1 flex-col px-4 pb-4">
        <span className="-mt-8 mb-2 w-fit rounded-full bg-card p-0.75">
          <StoreLogo store={store} section={section} dim={!isOpen} />
        </span>
        <h3 className={cn('text-title font-extrabold wrap-anywhere', !isOpen && 'text-muted-foreground')}>
          <bdi>{ownName(locale, store)}</bdi>
        </h3>
        {description && <OwnText className="text-small text-muted-foreground">{description}</OwnText>}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-small text-muted-foreground">
          {store.rating === null ? <Badge variant="new">{t('store.new')}</Badge> : <Rating store={store} />}
          {store.minOrderCents > 0 && (
            <span className="before:me-2 before:text-sand-500 before:content-['•']">
              {t('store.minOrder', { price: formatPrice(store.minOrderCents, locale) })}
            </span>
          )}
        </span>
        <span className="mt-1 empty:hidden">
          <ClosedLine status={status} now={now} />
        </span>
      </span>
    </Link>
  )
}

/** In the place of a card, and as large, so that the page does not jump. */
export function StoreCardSkeleton() {
  return (
    <div className={CARD}>
      <Skeleton className="aspect-16/7 w-full rounded-none" />
      <div className="flex flex-col gap-2 p-4 pt-8">
        <Skeleton className="h-5 w-3/5" />
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    </div>
  )
}
