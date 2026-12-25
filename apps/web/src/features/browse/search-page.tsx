import { isSearchable, searchProductsQuery, type Section, sortStores, statusOf, type StoreProduct, type StoreSummary } from '@laffa/api'
import { normalizeSearch, opensText } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { OneLine } from '../../components/one-line'
import { ownDescription, ownName } from '../../lib/names'
import { usePlace } from '../place/use-place'
import { ShopShell } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'
import { ItemPicture } from '../store/item-picture'
import { ItemPrice } from '../store/item-price'
import { Marked } from './marked'
import { SectionLinks } from './section-links'
import { StoreLogo } from './store-look'
import { useTownShop } from './use-town-shop'

export const SHOWN = ['all', 'stores', 'items'] as const
export type Shown = (typeof SHOWN)[number]

const CARD = 'flex gap-3 rounded-xl bg-card p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

function FoundStore({ store, section, query, now }: { store: StoreSummary; section: Section | undefined; query: string; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const status = statusOf(store, now)
  const opens = opensText(t, status, now, locale)
  const description = ownDescription(locale, store)
  return (
    <Link to="/stores/$storeId" params={{ storeId: store.id }} className={`${CARD} items-center`}>
      <StoreLogo store={store} section={section} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-extrabold wrap-anywhere">
          <Marked text={ownName(locale, store)} query={query} />
        </span>
        {description && <OneLine className="text-small text-muted-foreground">{description}</OneLine>}
      </span>
      <Badge variant={status.state}>
        {status.state === 'open' ? t('store.open') : status.state === 'paused' ? t('store.paused') : opens ? t('store.opensShort', { time: opens }) : t('store.closed')}
      </Badge>
    </Link>
  )
}

type FoundItemProps = { product: StoreProduct; store: StoreSummary; section: Section | undefined; query: string; now: number }

function FoundItem({ product, store, section, query, now }: FoundItemProps) {
  const locale = useLocale()
  return (
    <Link to="/stores/$storeId" params={{ storeId: store.id }} search={{ item: product.id }} className={CARD}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-extrabold wrap-anywhere">
          <Marked text={ownName(locale, product)} query={query} />
        </span>
        <OneLine className="text-small text-muted-foreground">{ownName(locale, store)}</OneLine>
        <span className="mt-auto pt-2">
          <ItemPrice product={product} offers={store.offers} now={now} />
        </span>
      </span>
      <ItemPicture product={product} section={section} />
    </Link>
  )
}

const matches = (store: StoreSummary, query: string) =>
  normalizeSearch(`${store.name} ${store.nameEn ?? ''}`).includes(normalizeSearch(query).trim())

const TITLE = 'text-h3'
const GRID = 'grid gap-3 sm:grid-cols-2 lg:gap-4'

type SearchPageProps = { query: string; shown: Shown; onShow(shown: Shown): void; onClear(): void }

export function SearchPage({ query, shown, onShow, onClear }: SearchPageProps) {
  const { t } = useTranslation()
  const now = useNow()
  const { center } = usePlace()
  const { stores, sections, sectionOf, failure } = useTownShop()
  const found = useQuery({ ...searchProductsQuery(usePublicClient(), center?.id ?? 0, query), enabled: center !== null })

  function content() {
    if (!stores || !sections) return failure ? <LoadFailed {...failure} /> : <Loading />
    if (!isSearchable(query)) return <SectionLinks sections={sections} stores={stores} />

    const { open, closed } = sortStores(stores.filter((store) => matches(store, query)), now)
    const foundStores = [...open, ...closed]
    // An item without its store came between two answers, and nobody could open it.
    const items = (found.data ?? []).flatMap((product) => {
      const store = stores.find(({ id }) => id === product.storeId)
      return store ? [{ product, store }] : []
    })
    if (found.isSuccess && foundStores.length + items.length === 0) {
      return (
        <div className="rounded-2xl bg-card px-4 py-10 shadow-sm">
          <EmptyState
            icon={Search}
            tone="navy"
            title={t('browse.noResults', { query })}
            description={t('browse.noResultsBody')}
            action={
              <Button type="button" variant="secondary" onClick={onClear}>
                {t('browse.clear')}
              </Button>
            }
          />
        </div>
      )
    }
    return (
      <>
        {found.isSuccess && (
          <ChoiceRow
            look="chips"
            label={t('browse.search')}
            value={shown}
            onChange={onShow}
            options={[
              { value: 'all', label: t('browse.all', { count: foundStores.length + items.length }) },
              { value: 'stores', label: t('browse.stores', { count: foundStores.length }) },
              { value: 'items', label: t('browse.items', { count: items.length }) },
            ]}
          />
        )}
        {shown !== 'items' && foundStores.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className={TITLE}>{t('browse.storesTitle')}</h2>
            <div className={GRID}>
              {foundStores.map((store) => (
                <FoundStore key={store.id} store={store} section={sectionOf(store)} query={query} now={now} />
              ))}
            </div>
          </section>
        )}
        {shown !== 'stores' && (items.length > 0 || !found.isSuccess) && (
          <section className="flex flex-col gap-3">
            <h2 className={TITLE}>{t('browse.itemsTitle')}</h2>
            {found.isPending && <Loading />}
            {found.isError && <LoadFailed error={found.error} isRetrying={found.isFetching} onRetry={() => void found.refetch()} />}
            <div className={`${GRID} lg:grid-cols-3`}>
              {items.map(({ product, store }) => (
                <FoundItem key={product.id} product={product} store={store} section={sectionOf(store)} query={query} now={now} />
              ))}
            </div>
          </section>
        )}
      </>
    )
  }

  return (
    <ShopShell header="search" hasNav={false} className="flex flex-col gap-4">
      <h1 className="sr-only">{t('browse.search')}</h1>
      {content()}
    </ShopShell>
  )
}

