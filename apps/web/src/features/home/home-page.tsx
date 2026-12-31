import { hasOffer, sortStores } from '@laffa/api'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Store, Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AllClosed } from '../browse/all-closed'
import { SectionLinks } from '../browse/section-links'
import { StoreList, StoreListSkeleton } from '../browse/store-list'
import { useTownShop } from '../browse/use-town-shop'
import { ShopShell } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'
import { Banners } from './banners'

const LAYOUT = 'flex flex-col gap-6 lg:gap-9'

export function HomePage() {
  const { t } = useTranslation()
  const now = useNow()
  const { stores, sections, hasCrafts, sectionOf, failure } = useTownShop()

  if (!stores || !sections) {
    return (
      <ShopShell header="home" className={LAYOUT}>
        {failure ? (
          <LoadFailed {...failure} />
        ) : (
          <>
            <Skeleton className="aspect-2/1 rounded-2xl lg:aspect-3/1" />
            <StoreListSkeleton />
          </>
        )}
      </ShopShell>
    )
  }

  const { open, closed } = sortStores(stores, now)
  const list = { sectionOf, now }
  return (
    <ShopShell
      header="home"
      notice={open.length === 0 && closed.length > 0 && <AllClosed title={t('browse.allClosed')} stores={closed} now={now} />}
      className={LAYOUT}
    >
      <h1 className="sr-only">{t('meta.description')}</h1>
      <Banners stores={stores} sections={sections} hasCrafts={hasCrafts} now={now} />
      <SectionLinks sections={sections} stores={stores} hasCrafts={hasCrafts} />
      <StoreList
        {...list}
        title={t('browse.offers')}
        mark={<Tag aria-hidden className="size-5 text-orange-600" />}
        stores={open.filter((store) => hasOffer(store, now))}
        isRow
      />
      <StoreList
        {...list}
        title={t('browse.openNow')}
        mark={<span aria-hidden className="mx-1 size-2.5 shrink-0 rounded-full bg-teal-500 ring-4 ring-teal-100" />}
        end={t('browse.storeCount', { count: open.length })}
        stores={open}
      />
      <StoreList {...list} title={t('browse.closedNow')} stores={closed} />
      {stores.length === 0 && <EmptyState icon={Store} title={t('browse.noStores')} />}
    </ShopShell>
  )
}
