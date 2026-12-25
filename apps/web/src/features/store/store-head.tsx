import type { StorePage } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Info, Search } from 'lucide-react'
import { type Ref, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { ownDescription, ownName } from '../../lib/names'
import { Rating, StoreCover, StoreLogo } from '../browse/store-look'
import { BackButton } from '../shell/back-button'
import { InfoSheet } from './info-sheet'
import { StatusLine, useOrdering } from './store-status'

const ROUND = 'ms-0 bg-card shadow-md'

/** `bottom` marks where it ends: past it, a phone shows the small header. */
export function StoreHead({ store, bottom }: { store: StorePage; bottom: Ref<HTMLSpanElement> }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { status, now } = useOrdering(store)
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const description = ownDescription(locale, store)
  const isOpen = status.state === 'open'
  return (
    <header className="relative bg-card lg:bg-transparent">
      <StoreCover store={store} section={store.section} dim={!isOpen} className="h-42 lg:h-56 lg:rounded-2xl" />
      <div className="absolute inset-x-4 top-4 flex justify-between lg:hidden">
        <BackButton className={ROUND} />
        <Button asChild variant="ghost" size="icon" className={ROUND}>
          <Link to="/search" aria-label={t('browse.search')}>
            <Search aria-hidden />
          </Link>
        </Button>
      </div>
      <div className="relative -mt-5 flex flex-col rounded-t-3xl bg-card px-4 pb-3 lg:mt-0 lg:min-h-28 lg:bg-transparent lg:ps-36 lg:pe-6 lg:pt-3">
        <span className="absolute -top-8 start-4 rounded-full bg-card p-1 lg:-top-12 lg:start-6">
          <span className="block lg:hidden">
            <StoreLogo store={store} section={store.section} dim={!isOpen} size="lg" />
          </span>
          <span className="hidden lg:block">
            <StoreLogo store={store} section={store.section} dim={!isOpen} size="xl" />
          </span>
        </span>
        <div className="flex items-start justify-between gap-3 pt-14 lg:pt-0">
          <h1 className="min-w-0 text-h2 wrap-anywhere lg:text-h1">
            <bdi>{ownName(locale, store)}</bdi>
          </h1>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setIsInfoOpen(true)}
            className="flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 text-hint font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Info aria-hidden className="size-4" />
            {t('store.info')}
          </button>
        </div>
        {description && <OwnText className="text-small text-muted-foreground">{description}</OwnText>}
        <div className="mt-1 flex flex-col gap-1 text-small text-muted-foreground lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-4">
          {store.rating === null ? (
            <span className="flex items-center gap-2">
              <Badge variant="new">{t('store.newLong')}</Badge>
              {t('store.noReviews')}
            </span>
          ) : (
            <Link
              to="/stores/$storeId/reviews"
              params={{ storeId: store.id }}
              className="-mx-1 flex min-h-7 w-fit items-center gap-1 rounded-lg px-1 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Rating store={store} />
              <ChevronRight aria-hidden className="size-4 text-foreground rtl:-scale-x-100" />
            </Link>
          )}
          <span className="flex flex-wrap items-center gap-x-2">
            <StatusLine status={status} now={now} />
            {store.minOrderCents > 0 && (
              <span className="before:me-2 before:text-sand-500 before:content-['•']">
                {t('store.minOrder', { price: formatPrice(store.minOrderCents, locale) })}
              </span>
            )}
          </span>
        </div>
      </div>
      <span ref={bottom} aria-hidden className="absolute bottom-0" />
      <InfoSheet store={store} open={isInfoOpen} onOpenChange={setIsInfoOpen} />
    </header>
  )
}
