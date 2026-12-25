import {
  type Database, type DayHours, minutesUntilOpen, type Named, normalizeSearch, type OfferRule, offerRunsAt, storeStatus,
} from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'
import { GROUPS, type ProductGroup, type ProductSummary, SUMMARY, toGroups, toSummary } from './items'
import { CHOICE, type Choice, toChoice, toNames } from './names'
import { sendAll } from './pages'

// What customers see. The database shows public stores only, but it shows a merchant or an admin more:
// read it with a client that has no session.

type Tables = Database['public']['Tables']

/** An offer of a store, as the rules in @laffa/shared read it. */
export type ShopOffer = OfferRule & Pick<Tables['offers']['Row'], 'id' | 'min_order_cents'>

export type StoreSummary = {
  id: string
  name: string
  nameEn: string | null
  description: string | null
  descriptionEn: string | null
  sectionId: number
  logoPath: string | null
  coverPath: string | null
  minOrderCents: number
  isPaused: boolean
  /** Null until somebody rates it. */
  rating: number | null
  ratingCount: number
  hours: DayHours[]
  offers: ShopOffer[]
}

export type StoreProduct = ProductSummary & {
  storeId: string
  description: string | null
  requiresPrescription: boolean
  hasOptions: boolean
}

export type StoreCategory = { id: string; name: string; nameEn: string | null; products: StoreProduct[] }

export type StorePage = StoreSummary & {
  phone: string
  address: string
  center: Choice
  section: Named & { id: number; slug: string; icon: string; color: Database['public']['Enums']['brand_color']; allowsPrescription: boolean }
  /** In the order of the merchant, and only those with items. */
  categories: StoreCategory[]
}

/** The key of everything customers see of the stores. */
export const SHOP_KEY = ['shop']

/** Pages ask again when somebody comes back to them, but not at every step. */
const FRESH_MS = 30_000

const STORE = `id, name, name_en, description, description_en, section_id, logo_path, cover_path, min_order_cents, is_paused, rating_avg, rating_count,
  hours:store_hours(weekday, opens_at, closes_at),
  offers(id, target, product_id, category_id, discount_type, percent, amount_cents, min_order_cents, starts_at, ends_at, weekdays,
    daily_from, daily_to, is_active, stopped_at)` as const
type StoreRow = Pick<
  Tables['stores']['Row'],
  | 'id' | 'name' | 'name_en' | 'description' | 'description_en' | 'section_id' | 'logo_path' | 'cover_path' | 'min_order_cents' | 'is_paused'
  | 'rating_avg' | 'rating_count'
> & { hours: Pick<Tables['store_hours']['Row'], 'weekday' | 'opens_at' | 'closes_at'>[]; offers: ShopOffer[] }

const toStore = (row: StoreRow): StoreSummary => ({
  id: row.id,
  name: row.name,
  nameEn: row.name_en,
  description: row.description,
  descriptionEn: row.description_en,
  sectionId: row.section_id,
  logoPath: row.logo_path,
  coverPath: row.cover_path,
  minOrderCents: row.min_order_cents,
  isPaused: row.is_paused,
  rating: row.rating_avg,
  ratingCount: row.rating_count,
  hours: row.hours.map((day) => ({ weekday: day.weekday, opensAt: day.opens_at.slice(0, 5), closesAt: day.closes_at.slice(0, 5) })),
  offers: row.offers,
})

/** Every store of a town. The home page, the sections and the search all show parts of it. */
export function centerStoresQuery(client: LaffaClient, centerId: number) {
  return queryOptions({
    queryKey: [...SHOP_KEY, 'stores', centerId],
    staleTime: FRESH_MS,
    queryFn: async (): Promise<StoreSummary[]> =>
      (
        await sendAll((from, to) => client.from('stores').select(STORE).eq('center_id', centerId).order('id').range(from, to))
      ).map(toStore),
  })
}

const PRODUCT = `${SUMMARY}, store_id, description, requires_prescription, groups:product_option_groups(id)` as const
type ProductRow = Parameters<typeof toSummary>[0] &
  Pick<Tables['products']['Row'], 'store_id' | 'description' | 'requires_prescription'> & { groups: unknown[] }
const toProduct = (row: ProductRow): StoreProduct => ({
  ...toSummary(row),
  storeId: row.store_id,
  description: row.description,
  requiresPrescription: row.requires_prescription,
  hasOptions: row.groups.length > 0,
})

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** A store with its whole menu. Null if there is no such store, or customers may not see it. */
export function storeQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...SHOP_KEY, 'store', id],
    staleTime: FRESH_MS,
    async queryFn(): Promise<StorePage | null> {
      // The database would call a link that was cut short an error.
      if (!UUID.test(id)) return null
      const [{ data: store }, { data: categories }, products] = await Promise.all([
        send(
          client
            .from('stores')
            .select(`${STORE}, phone, address, center:centers(${CHOICE}), section:sections(${CHOICE}, slug, icon, color, allows_prescription)`)
            .eq('id', id)
            .maybeSingle(),
        ),
        send(client.from('store_categories').select('id, name, name_en').eq('store_id', id).eq('is_hidden', false).order('position').order('id')),
        sendAll((from, to) =>
          client.from('products').select(PRODUCT).eq('store_id', id).order('position').order('id').range(from, to),
        ),
      ])
      if (!store) return null
      const { center, section } = store
      const menu = new Map<string, StoreProduct[]>()
      for (const product of products.map(toProduct)) menu.set(product.categoryId, [...(menu.get(product.categoryId) ?? []), product])
      return {
        ...toStore(store),
        phone: store.phone,
        address: store.address,
        center: toChoice(center),
        section: {
          id: section.id,
          slug: section.slug,
          ...toNames(section),
          icon: section.icon,
          color: section.color,
          allowsPrescription: section.allows_prescription,
        },
        categories: (categories ?? []).flatMap((category) => {
          const own = menu.get(category.id)
          return own ? [{ id: category.id, name: category.name, nameEn: category.name_en, products: own }] : []
        }),
      }
    },
  })
}

/** What somebody chooses for an item. Null if the item is gone: without its choices it must not be added. */
export function productOptionsQuery(client: LaffaClient, productId: string) {
  return queryOptions({
    queryKey: [...SHOP_KEY, 'options', productId],
    staleTime: FRESH_MS,
    async queryFn(): Promise<ProductGroup[] | null> {
      const { data } = await send(client.from('products').select(`id, ${GROUPS}`).eq('id', productId).maybeSingle())
      return data && toGroups(data.groups)
    },
  })
}

export type StoreReview = {
  id: string
  /** The first name only. */
  name: string
  stars: number
  comment: string | null
  reply: string | null
  createdAt: string
}

const REVIEWS = 20

/** The reviews that everybody may read, the newest first. */
export function storeReviewsQuery(client: LaffaClient, storeId: string) {
  return infiniteQueryOptions({
    queryKey: [...SHOP_KEY, 'reviews', storeId],
    staleTime: FRESH_MS,
    async queryFn({ pageParam }): Promise<StoreReview[]> {
      let request = client
        .from('store_reviews')
        .select('order_id, reviewer_name, stars, comment, reply, created_at')
        .eq('store_id', storeId)
        .is('is_hidden', false)
      if (pageParam) request = request.lt('created_at', pageParam)
      const { data } = await send(request.order('created_at', { ascending: false }).limit(REVIEWS))
      return (data ?? []).map((row) => ({
        id: row.order_id,
        name: row.reviewer_name,
        stars: row.stars,
        comment: row.comment,
        reply: row.reply,
        createdAt: row.created_at,
      }))
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < REVIEWS ? null : (last.at(-1)?.createdAt ?? null)),
  })
}

/** The database looks for nothing shorter. */
export const isSearchable = (text: string) => normalizeSearch(text).trim().length >= 2

/** Items of a town by name, the best match first. */
export function searchProductsQuery(client: LaffaClient, centerId: number, text: string) {
  const query = text.trim()
  return queryOptions({
    queryKey: [...SHOP_KEY, 'search', centerId, query],
    staleTime: FRESH_MS,
    async queryFn(): Promise<StoreProduct[]> {
      if (!isSearchable(query)) return []
      const { data } = await send(client.rpc('search_products', { p_center_id: centerId, p_query: query }).select(PRODUCT))
      return (data ?? []).map(toProduct)
    },
  })
}

export const statusOf = (store: Pick<StoreSummary, 'hours' | 'isPaused'>, now: number) => storeStatus(store.hours, store.isPaused, now)

/**
 * Open stores by their stars, with those that nobody rated last. Then closed ones by when they open: those that
 * do not say when are near the end, and those that paused at the very end.
 */
export function sortStores(stores: readonly StoreSummary[], now: number): { open: StoreSummary[]; closed: StoreSummary[] } {
  const known = stores.map((store) => {
    const status = statusOf(store, now)
    const wait = status.state === 'paused' ? Infinity : (minutesUntilOpen(status, now) ?? Number.MAX_SAFE_INTEGER)
    return { store, isOpen: status.state === 'open', wait }
  })
  type Known = (typeof known)[number]
  const byStars = (a: Known, b: Known) =>
    (b.store.rating ?? 0) - (a.store.rating ?? 0) || b.store.ratingCount - a.store.ratingCount || a.store.id.localeCompare(b.store.id)
  return {
    open: known.filter(({ isOpen }) => isOpen).sort(byStars).map(({ store }) => store),
    closed: known
      .filter(({ isOpen }) => !isOpen)
      .sort((a, b) => (a.wait === b.wait ? byStars(a, b) : a.wait - b.wait))
      .map(({ store }) => store),
  }
}

/** Whether an offer of the store counts at this moment. */
export const hasOffer = (store: Pick<StoreSummary, 'offers'>, now: number) => store.offers.some((offer) => offerRunsAt(offer, now))
