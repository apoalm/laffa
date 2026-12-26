import { categoriesQuery, type Category, MENU_KEY, offersQuery, type Offer, productsQuery, type ProductSummary, setProductAvailable } from '@laffa/api'
import { formatNumber, normalizeSearch } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Input } from '@laffa/ui/components/input'
import { Switch } from '@laffa/ui/components/switch'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ListOrdered, Plus, Search, UtensilsCrossed } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useNow } from '../../../lib/use-now'
import { Split } from '../../dashboard/split'
import { useChange } from '../../dashboard/use-change'
import { useMyStore } from '../shell/my-store'
import { ItemThumb, offerOn, Price } from './item-parts'

/** Turns an item on or off at once, from the list or from the item itself. */
export function AvailableSwitch({ product }: { product: Pick<ProductSummary, 'id' | 'name' | 'isAvailable'> }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const change = useChange(MENU_KEY, (isAvailable: boolean) => setProductAvailable(client, product.id, isAvailable))
  return (
    <Switch
      checked={product.isAvailable}
      onCheckedChange={(next) => change.mutate(next)}
      label={t('merchant.items.availableFor', { name: product.name })}
      pending={change.isPending}
    />
  )
}

/** An item always belongs to a category, so that comes first. */
export function FirstCategory() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <EmptyState
      icon={ListOrdered}
      title={t('merchant.categories.first')}
      description={t('merchant.categories.firstHint')}
      action={
        <Button onClick={() => void navigate({ to: '/merchant/categories' })}>
          <Plus aria-hidden />
          {t('merchant.categories.add')}
        </Button>
      }
    />
  )
}

type ItemRowProps = { product: ProductSummary; offers: Offer[]; now: number; filter: ItemFilter }

function ItemRow({ product, offers, now, filter }: ItemRowProps) {
  const { t } = useTranslation()
  const best = offerOn(product, offers, now)
  return (
    <li className="flex items-center gap-2 rounded-xl border-2 border-transparent bg-card pe-3 shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        to="/merchant/items/$productId"
        params={{ productId: product.id }}
        search={filter}
        activeOptions={{ includeSearch: false }}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2.5 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ItemThumb imagePath={product.imagePath} isDim={!product.isAvailable} />
        <span className={product.isAvailable ? 'min-w-0' : 'min-w-0 text-muted-foreground'}>
          <span className="block leading-6 font-extrabold wrap-anywhere">
            <bdi>{product.name}</bdi>
          </span>{' '}
          <span className="flex flex-wrap items-center gap-2 text-small">
            <Price cents={product.priceCents} unit={product.unit} offerCents={best?.cents} />{' '}
            {!product.isAvailable && <Badge variant="soldout">{t('merchant.items.soldOut')}</Badge>}
          </span>
        </span>
      </Link>
      <AvailableSwitch product={product} />
    </li>
  )
}

export type ItemFilter = { category?: string; q?: string }

type CategoryPartProps = Omit<ItemRowProps, 'product'> & { category: Category; products: ProductSummary[] }

function CategoryPart({ category, products, ...row }: CategoryPartProps) {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id={titleId} className="text-small font-semibold text-muted-foreground wrap-anywhere">
          <bdi>{category.name}</bdi>
        </h2>
        {category.isHidden && <Badge variant="closed">{t('merchant.categories.hiddenNote')}</Badge>}
      </div>
      <ul className="flex flex-col gap-3">
        {products.map((product) => (
          <ItemRow key={product.id} product={product} {...row} />
        ))}
      </ul>
    </section>
  )
}

type SearchInputProps = { label: string; value: string; onChange(value: string): void }

/** The address holds `value`, a moment behind the typing. So the box follows it only when the change came from elsewhere. */
function SearchInput({ label, value, onChange }: SearchInputProps) {
  const box = useRef<HTMLInputElement>(null)
  const typed = useRef<string[]>([])
  useEffect(() => {
    const own = typed.current.indexOf(value)
    typed.current = own === -1 ? [] : typed.current.slice(own + 1)
    if (own === -1 && box.current) box.current.value = value
  }, [value])
  return (
    <Input
      ref={box}
      type="search"
      aria-label={label}
      placeholder={label}
      autoComplete="off"
      defaultValue={value}
      onChange={(event) => {
        typed.current.push(event.target.value)
        onChange(event.target.value)
      }}
      className="rounded-full ps-12"
    />
  )
}

/** The menu of the store. `detail` is the item that is open, if any. */
export function ItemsPage({ filter, detail }: { filter: ItemFilter; detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const client = useSupabase()
  const store = useMyStore()
  const now = useNow()
  const categories = useQuery(categoriesQuery(client, store.id))
  const products = useQuery(productsQuery(client, store.id))
  // Only for the prices, so the list does not wait for them.
  const { data: offers = [] } = useQuery(offersQuery(client, store.id))
  const failed = [categories, products].find((query) => query.isError && !query.data)

  const add = () => void navigate({ to: '/merchant/items/$productId', params: { productId: 'new' }, search: filter })
  // The item that is open stays open beside the list.
  const change = (next: ItemFilter) => void navigate({ to: '.', search: next, replace: true })

  const words = normalizeSearch(filter.q ?? '').trim()
  const isShown = (product: ProductSummary) => !words || normalizeSearch(`${product.name} ${product.nameEn ?? ''}`).includes(words)
  const shown = products.data?.filter(isShown) ?? []
  // A category that another device deleted is no filter any more.
  const category = categories.data?.find(({ id }) => id === filter.category)?.id
  const parts = (categories.data ?? [])
    .filter(({ id }) => !category || id === category)
    .map((one) => ({ category: one, products: shown.filter((product) => product.categoryId === one.id) }))
    .filter((part) => part.products.length > 0)

  const count = (label: string, items: number) => `${label} ${formatNumber(items, locale)}`
  const hasCategories = Boolean(categories.data?.length)
  const isEmpty = products.data?.length === 0

  const list = failed ? (
    <LoadFailed
      error={failed.error}
      isRetrying={categories.isFetching || products.isFetching}
      onRetry={() => void Promise.all([categories.refetch(), products.refetch()])}
    />
  ) : !categories.data || !products.data ? (
    <Loading />
  ) : !hasCategories ? (
    <FirstCategory />
  ) : isEmpty ? (
    <EmptyState icon={UtensilsCrossed} title={t('merchant.items.empty')} description={t('merchant.items.emptyHint')} />
  ) : parts.length === 0 ? (
    <p className="py-8 text-center text-muted-foreground">{t(words ? 'merchant.items.noResults' : 'merchant.categories.noItems')}</p>
  ) : (
    <div className="flex flex-col gap-5">
      {parts.map((part) => (
        <CategoryPart key={part.category.id} {...part} offers={offers} now={now} filter={filter} />
      ))}
    </div>
  )

  return (
    <Split
      title={t('merchant.nav.items')}
      action={
        isWide && (
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => void navigate({ to: '/merchant/categories' })}>
              <ListOrdered aria-hidden />
              {t('merchant.categories.title')}
            </Button>
            {hasCategories && (
              <Button variant="secondary" onClick={add}>
                <Plus aria-hidden />
                {t('merchant.items.add')}
              </Button>
            )}
          </div>
        )
      }
      headerAction={
        <>
          <Button variant="outline" className="min-h-11 px-4 text-small" onClick={() => void navigate({ to: '/merchant/categories' })}>
            {t('merchant.categories.title')}
          </Button>
          {hasCategories && (
            <Button variant="secondary" size="icon-sm" aria-label={t('merchant.items.add')} onClick={add}>
              <Plus aria-hidden />
            </Button>
          )}
        </>
      }
      toolbar={
        hasCategories &&
        !isEmpty && (
          <div className="flex shrink-0 flex-col gap-3 lg:flex-row lg:gap-5">
            <div className="relative lg:w-72 lg:shrink-0 xl:w-90">
              <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-4 my-auto size-5 text-muted-foreground" />
              <SearchInput label={t('merchant.items.search')} value={filter.q ?? ''} onChange={(q) => change({ ...filter, q: q || undefined })} />
            </div>
            <ChoiceRow
              look="chips"
              label={t('merchant.items.category')}
              value={category ?? ''}
              options={[
                { value: '', label: count(t('merchant.items.all'), products.data?.length ?? 0) },
                ...(categories.data ?? []).map((one) => ({
                  value: one.id,
                  label: count(one.name, products.data?.filter((product) => product.categoryId === one.id).length ?? 0),
                })),
              ]}
              onChange={(next) => change({ ...filter, category: next || undefined })}
              className="min-w-0 max-lg:-mx-5 max-lg:px-5"
            />
          </div>
        )
      }
      list={list}
      // Next to the list, it would only say once more that nothing has loaded.
      detail={isWide && !hasCategories ? null : detail}
      empty={hasCategories && !isEmpty ? t('merchant.items.pick') : undefined}
    />
  )
}
