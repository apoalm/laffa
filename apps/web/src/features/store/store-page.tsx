import { type StorePage as Store, storeQuery } from '@laffa/api'
import { formatDate, formatPrice, nameIn, offerRunsAt } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { cn } from '@laffa/ui/lib/utils'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FileText, MapPin, Moon, Search, Store as StoreIcon, Tag } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ownName } from '../../lib/names'
import { usePlace } from '../place/use-place'
import { BackButton } from '../shell/back-button'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { CartPanel } from './cart-panel'
import { ItemCard } from './item-card'
import { ItemSheet } from './item-sheet'
import { categoryId, MenuTabs } from './menu-tabs'
import { StoreHead } from './store-head'
import { useOrdering } from './store-status'

/** Also for a store that stopped working with us: its links live on. */
export function StoreGone() {
  const { t } = useTranslation()
  return (
    <ShopShell header={<TitleBar hasBack title={t('browse.storesTitle')} />} className="flex flex-col justify-center">
      <EmptyState
        icon={StoreIcon}
        title={t('store.gone')}
        description={t('store.goneBody')}
        action={
          <Button asChild>
            <Link to="/">{t('cart.browse')}</Link>
          </Button>
        }
      />
    </ShopShell>
  )
}

function Banner({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div role="note" className="flex gap-3 rounded-xl bg-navy-800 px-4 py-3 text-small text-white [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0">
      {icon}
      <div className="min-w-0">
        <h2 className="text-small font-extrabold">{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** The link of a store brings its town along. Somebody who chose another one has to change it first. */
function useTownOf(store: Store) {
  const { place, choose } = usePlace()
  const isNew = place === null
  const { id } = store.center
  const latest = useRef(choose)
  useEffect(() => {
    latest.current = choose
  })
  useEffect(() => {
    if (isNew) void latest.current({ centerId: id, zoneId: null })
  }, [isNew, id])
  return useMutation({ mutationFn: () => choose({ centerId: id, zoneId: null }) })
}

function Notices({ store }: { store: Store }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { center } = usePlace()
  const { now, status, isElsewhere, opens } = useOrdering(store)
  const change = useTownOf(store)
  const town = nameIn(locale, store.center)
  const offers = store.offers.filter((offer) => offer.target === 'order' && offerRunsAt(offer, now))
  return (
    <>
      {isElsewhere && (
        <Banner icon={<MapPin aria-hidden />} title={t('place.otherTownStore', { town })}>
          {center && <p>{t('place.otherTownBody', { current: nameIn(locale, center) })}</p>}
          <Button type="button" variant="secondary" loading={change.isPending} onClick={() => change.mutate()} className="mt-2">
            {t('place.switchTown', { town })}
          </Button>
        </Banner>
      )}
      {status.state !== 'open' && (
        <Banner icon={<Moon aria-hidden className="text-yellow-300" />} title={status.state === 'paused' ? t('store.pausedLong') : t('store.closedTitle')}>
          {opens && <p>{t('store.closedBody', { time: opens })}</p>}
        </Banner>
      )}
      {offers.map((offer) => (
        <div key={offer.id} className="flex items-center gap-3 rounded-xl bg-card p-3 shadow-sm">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-yellow-100 text-yellow-900">
            <Tag aria-hidden className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-body font-extrabold">
              {t('store.orderOffer', { discount: offer.percent === null ? formatPrice(offer.amount_cents ?? 0, locale) : `${offer.percent}%` })}
            </h2>
            <p className="text-hint text-muted-foreground">
              {t('store.orderOfferHint', { min: formatPrice(offer.min_order_cents ?? 0, locale), date: formatDate(offer.ends_at, locale) })}
            </p>
          </div>
        </div>
      ))}
    </>
  )
}

/** The small header of a phone, once the large one is out of sight. */
function useIsPast() {
  const mark = useRef<HTMLSpanElement>(null)
  const [isPast, setIsPast] = useState(false)
  useEffect(() => {
    if (!mark.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setIsPast(!entry.isIntersecting && entry.boundingClientRect.top < 100)
    }, { rootMargin: '-64px 0px 0px' })
    observer.observe(mark.current)
    return () => observer.disconnect()
  }, [])
  return { mark, isPast }
}

type StorePageProps = { id: string; itemId: string | undefined; onOpenItem(id: string | undefined): void }

export function StorePage({ id, itemId, onOpenItem }: StorePageProps) {
  const { data: store, ...query } = useQuery(storeQuery(usePublicClient(), id))
  if (store === null) return <StoreGone />
  if (store) return <OpenStore store={store} itemId={itemId} onOpenItem={onOpenItem} />
  return (
    <ShopShell header={<TitleBar hasBack title="" />} hasNav={false}>
      {query.isError ? (
        <LoadFailed error={query.error} isRetrying={query.isFetching} onRetry={() => void query.refetch()} />
      ) : (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-42 rounded-2xl lg:h-56" />
          <Loading />
        </div>
      )}
    </ShopShell>
  )
}

function OpenStore({ store, itemId, onOpenItem }: { store: Store } & Omit<StorePageProps, 'id'>) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { mark, isPast } = useIsPast()
  const { now, canOrder, opens } = useOrdering(store)
  const products = store.categories.flatMap((category) => category.products)
  const opened = products.find((product) => product.id === itemId)
  const hasTabs = store.categories.length > 1
  const name = ownName(locale, store)
  return (
    <ShopShell header={null} hasNav={false} className="max-lg:p-0">
      <StoreHead store={store} bottom={mark} />
      <div
        // The name of the store is on the page already.
        aria-hidden={!isPast}
        className={cn('fixed inset-x-0 top-0 z-30 flex h-16 items-center gap-2 bg-card px-4 lg:hidden', isPast ? 'shadow-xs' : 'invisible')}
      >
        <BackButton />
        <span className="min-w-0 flex-1 truncate text-title font-extrabold">
          <bdi>{name}</bdi>
        </span>
        <Button asChild variant="ghost" size="icon">
          <Link to="/search" aria-label={t('browse.search')}>
            <Search aria-hidden />
          </Link>
        </Button>
      </div>
      <div
        className={cn(
          'lg:mt-6 lg:grid lg:items-start lg:gap-6',
          hasTabs ? 'lg:grid-cols-[12rem_1fr_20rem]' : 'lg:grid-cols-[1fr_20rem]',
        )}
      >
        {hasTabs && <MenuTabs categories={store.categories} className="z-20 max-lg:sticky max-lg:top-16 lg:sticky lg:top-6" />}
        <div className="flex min-w-0 flex-col gap-4 px-4 pt-4 pb-24 lg:p-0">
          <Notices store={store} />
          {store.categories.map((category) => (
            <section key={category.id} id={categoryId(category.id)} aria-labelledby={`${categoryId(category.id)}-title`} className="scroll-mt-32 lg:scroll-mt-6">
              <h2 id={`${categoryId(category.id)}-title`} className="mb-3 text-h3">
                <bdi>{ownName(locale, category)}</bdi>
              </h2>
              <div className="grid gap-3 xl:grid-cols-2">
                {category.products.map((product) => (
                  <ItemCard
                    key={product.id}
                    product={product}
                    store={{ ...store, centerId: store.center.id }}
                    section={store.section}
                    now={now}
                    canOrder={canOrder}
                    opens={opens}
                    onOpen={() => onOpenItem(product.id)}
                  />
                ))}
              </div>
            </section>
          ))}
          {products.some(({ requiresPrescription }) => requiresPrescription) && (
            <Banner icon={<FileText aria-hidden />} title={t('store.rxTitle')}>
              <p>{t('store.rxBody')}</p>
            </Banner>
          )}
        </div>
        <div className="sticky top-6 max-lg:hidden">
          <CartPanel />
        </div>
      </div>
      {opened && <ItemSheet key={opened.id} store={store} product={opened} onClose={() => onOpenItem(undefined)} />}
    </ShopShell>
  )
}
