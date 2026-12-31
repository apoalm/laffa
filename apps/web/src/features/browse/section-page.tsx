import { type Section, sortStores, type StoreSummary } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Chip } from '@laffa/ui/components/chip'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { NotFoundPage } from '@laffa/web-core/components/fallback-pages'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link, Navigate } from '@tanstack/react-router'
import { Clock, Search, Star, Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SectionCard } from '../prescription/entry-cards'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'
import { AllClosed } from './all-closed'
import { StoreList, StoreListSkeleton } from './store-list'
import { isCrafts, isShown, useTownShop } from './use-town-shop'

export type SectionFilters = { top?: true; open?: true }

/** The stars decide the order among open stores anyway. Asked for, they also decide it among closed ones. */
const byStars = (a: StoreSummary, b: StoreSummary) => (b.rating ?? 0) - (a.rating ?? 0) || b.ratingCount - a.ratingCount

function SearchLink() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="ghost" size="icon" className="lg:hidden">
      <Link to="/search" aria-label={t('browse.search')}>
        <Search aria-hidden />
      </Link>
    </Button>
  )
}

type SectionPageProps = { slug: string; filters: SectionFilters; onFilter(next: SectionFilters): void }

export function SectionPage({ slug, filters, onFilter }: SectionPageProps) {
  const locale = useLocale()
  const { stores, sections, sectionOf, failure } = useTownShop()
  const { t } = useTranslation()
  const section = sections?.find((one) => one.slug === slug && isShown(one))
  // The server sends whoever comes with a link there itself.
  if (sections?.some((one) => one.slug === slug && isCrafts(one))) return <Navigate to="/services" replace />
  if (sections && !section) return <NotFoundPage />
  const own = section && stores?.filter(({ sectionId }) => sectionId === section.id)
  return (
    <ShopShell
      header={
        <TitleBar
          hasBack
          start={section && <SectionTile size="sm" color={section.color} icon={section.icon} />}
          title={section && nameIn(locale, section)}
          note={own && t('browse.storeCount', { count: own.length })}
          end={<SearchLink />}
        />
      }
      className="flex flex-col gap-4"
    >
      {own ? (
        <Stores
          section={section}
          stores={own}
          sectionOf={sectionOf}
          filters={filters}
          onFilter={onFilter}
        />
      ) : failure ? (
        <LoadFailed {...failure} />
      ) : (
        <StoreListSkeleton />
      )}
    </ShopShell>
  )
}

type StoresProps = Omit<SectionPageProps, 'slug'> & {
  section: Section
  stores: StoreSummary[]
  sectionOf(store: StoreSummary): Section | undefined
}

function Stores({ section, stores, sectionOf, filters, onFilter }: StoresProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { open, closed } = sortStores(stores, now)
  const shownClosed = filters.open ? [] : filters.top ? closed.toSorted(byStars) : closed
  if (stores.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={Store} title={t('browse.noStores')} description={t('browse.noStoresBody')} />
      </div>
    )
  }
  return (
    <>
      {section.allowsPrescription && open.length > 0 && <SectionCard />}
      {open.length === 0 && (
        <AllClosed title={t('browse.sectionClosed', { section: nameIn(locale, section) })} stores={closed} now={now}>
          {t('browse.browseUntil')}
        </AllClosed>
      )}
      {/* On a wide screen the filters stand across from the title, which is the line above. */}
      <div className="flex flex-col gap-3 lg:order-first lg:-mt-17 lg:mb-2 lg:self-end">
        {stores.length > 1 && (
          <div className="flex gap-2">
            <Chip pressed={filters.top ?? false} onClick={() => onFilter({ ...filters, top: filters.top ? undefined : true })}>
              <Star aria-hidden />
              {t('browse.topRated')}
            </Chip>
            <Chip pressed={filters.open ?? false} onClick={() => onFilter({ ...filters, open: filters.open ? undefined : true })}>
              <Clock aria-hidden />
              {t('browse.openOnly')}
            </Chip>
          </div>
        )}
        <p className="text-small text-muted-foreground lg:hidden">{t('browse.storeCount', { count: open.length + shownClosed.length })}</p>
      </div>
      {open.length > 0 && <StoreList title={t('browse.openNow')} stores={open} sectionOf={sectionOf} now={now} hasPlainTitle />}
      {open.length === 0 && filters.open && <p className="py-8 text-center text-muted-foreground">{t('browse.noneOpen')}</p>}
      <StoreList title={t('browse.closedNow')} stores={shownClosed} sectionOf={sectionOf} now={now} />
    </>
  )
}
