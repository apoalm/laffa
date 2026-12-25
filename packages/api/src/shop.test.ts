import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import {
  centerStoresQuery, hasOffer, productOptionsQuery, searchProductsQuery, sortStores, type StorePage, storeQuery, storeReviewsQuery,
  type StoreSummary,
} from './shop'
import { createStubClient } from './stub-client'

const STORE = '00000000-0000-4000-9000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>
/** Winter time in Cairo is two hours ahead of UTC. 24 December 2026 is a Thursday. */
const now = Date.parse('2026-12-24T15:00:00+02:00')

const storeRow = {
  id: STORE, name: 'كشري التحرير', name_en: 'Koshary El Tahrir', description: 'كشري · طواجن', description_en: null, section_id: 1,
  logo_path: 'logo.webp', cover_path: null, min_order_cents: 5000, is_paused: false, rating_avg: 4.8, rating_count: 320,
  hours: [{ weekday: 4, opens_at: '13:00:00', closes_at: '02:00:00' }],
  offers: [],
}
const summary = {
  id: STORE, name: 'كشري التحرير', nameEn: 'Koshary El Tahrir', description: 'كشري · طواجن', descriptionEn: null, sectionId: 1,
  logoPath: 'logo.webp', coverPath: null, minOrderCents: 5000, isPaused: false, rating: 4.8, ratingCount: 320,
  hours: [{ weekday: 4, opensAt: '13:00', closesAt: '02:00' }], offers: [],
}
const itemRow = (id: string, category: string, position: number, more: object = {}) => ({
  id, store_id: STORE, category_id: category, name: id, name_en: null, image_path: null, sale_unit: 'piece', price_cents: 4500, is_available: true,
  description: null, requires_prescription: false, position, groups: [], ...more,
})
const item = (id: string, category: string, more: object = {}) => ({
  id, storeId: STORE, categoryId: category, name: id, nameEn: null, imagePath: null, unit: 'piece' as const, priceCents: 4500, isAvailable: true,
  description: null, requiresPrescription: false, hasOptions: false, ...more,
})

describe('the stores of a town', () => {
  it('come with what a card shows', async () => {
    const { client, calls } = createStubClient({ body: [storeRow] })
    await expect(read(centerStoresQuery(client, 7))).resolves.toEqual([summary])
    expect(calls[0]).toMatchObject({ path: 'stores', query: { center_id: 'eq.7', order: 'id.asc', limit: '1000' } })
  })

  it('never ask for the phone or the address of everybody', async () => {
    const { client, calls } = createStubClient({ body: [] })
    await read(centerStoresQuery(client, 7))
    expect(calls[0]?.query.select).not.toMatch(/phone|address|merchant/)
  })
})

describe('a store', () => {
  const answers = (store: object | null) =>
    createStubClient(({ path }) => {
      if (path === 'stores') return { body: store ? [store] : [] }
      if (path === 'store_categories') return { body: [{ id: 'grills', name: 'مشويات', name_en: 'Grills' }, { id: 'empty', name: 'فاضية', name_en: null }, { id: 'drinks', name: 'مشروبات', name_en: null }] }
      return { body: [itemRow('cola', 'drinks', 1), itemRow('kofta', 'grills', 1, { groups: [{ id: 'size' }] }), itemRow('kebab', 'grills', 2, { is_available: false })] }
    })
  const page = {
    ...storeRow, phone: '01012345678', address: 'شارع الجيش',
    center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
    section: { id: 1, slug: 'restaurants', name_ar: 'مطاعم', name_en: 'Restaurants', icon: 'utensils', color: 'orange', allows_prescription: false },
  }

  it('comes with its menu, without categories that have nothing', async () => {
    const { client } = answers(page)
    await expect(read(storeQuery(client, STORE))).resolves.toEqual({
      ...summary, phone: '01012345678', address: 'شارع الجيش',
      center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' },
      section: { id: 1, slug: 'restaurants', nameAr: 'مطاعم', nameEn: 'Restaurants', icon: 'utensils', color: 'orange', allowsPrescription: false },
      categories: [
        { id: 'grills', name: 'مشويات', nameEn: 'Grills', products: [item('kofta', 'grills', { hasOptions: true }), item('kebab', 'grills', { isAvailable: false })] },
        { id: 'drinks', name: 'مشروبات', nameEn: null, products: [item('cola', 'drinks')] },
      ],
    } satisfies StorePage)
  })

  it('is null if customers may not see it, or if the link is wrong', async () => {
    await expect(read(storeQuery(answers(null).client, STORE))).resolves.toBeNull()
    const wrong = answers(page)
    await expect(read(storeQuery(wrong.client, 'nothing'))).resolves.toBeNull()
    expect(wrong.calls).toEqual([])
  })

  it('is not taken for gone while there is no connection', async () => {
    const { client } = createStubClient({ status: 503, body: { message: 'down' } })
    await expect(read(storeQuery(client, STORE))).rejects.toMatchObject({ code: 'network' })
  }, 15_000)
})

describe('the choices of an item', () => {
  const option = (id: string, position: number) => ({ id, name: id, name_en: null, price_cents: 500, is_available: true, position })

  it('are in their order', async () => {
    const { client } = createStubClient({
      body: [{
        groups: [
          { id: 'extras', name: 'إضافات', name_en: null, min_select: 0, max_select: 2, position: 2, options: [option('b', 2), option('a', 1)] },
          { id: 'size', name: 'الحجم', name_en: 'Size', min_select: 1, max_select: 1, position: 1, options: [] },
        ],
      }],
    })
    const groups = await read<{ id: string; options: { id: string }[] }[]>(productOptionsQuery(client, 'p'))
    expect(groups.map(({ id, options }) => [id, options.map((one) => one.id)])).toEqual([['size', []], ['extras', ['a', 'b']]])
  })

  it('are null if the item is gone, so that nobody adds it without them', async () => {
    await expect(read(productOptionsQuery(createStubClient({ body: [] }).client, 'p'))).resolves.toBeNull()
  })
})

describe('the reviews of a store', () => {
  it('come newest first, 20 at a time, without the hidden ones', async () => {
    const row = { order_id: 'o', reviewer_name: 'منى', stars: 5, comment: 'تحفة', reply: 'شكرًا', created_at: '2026-12-24T10:00:00Z' }
    const { client, calls } = createStubClient({ body: [row] })
    const query = storeReviewsQuery(client, STORE)
    const { pages } = await new QueryClient().fetchInfiniteQuery(query)
    expect(pages).toEqual([[{ id: 'o', name: 'منى', stars: 5, comment: 'تحفة', reply: 'شكرًا', createdAt: '2026-12-24T10:00:00Z' }]])
    expect(calls[0]?.query).toMatchObject({ store_id: `eq.${STORE}`, is_hidden: 'is.false', order: 'created_at.desc', limit: '20' })
    const full = Array.from({ length: 20 }, (_, index) => ({ createdAt: `t${index}` })) as never[]
    expect(query.getNextPageParam(full, [], null, [])).toBe('t19')
    expect(query.getNextPageParam(full.slice(1), [], null, [])).toBeNull()
  })
})

describe('searching items', () => {
  it('asks for one town, and keeps the order of the answer', async () => {
    const { client, calls } = createStubClient({ body: [itemRow('كشري كبير', 'c', 3), itemRow('كشري', 'c', 1)] })
    await expect(read(searchProductsQuery(client, 7, ' كشري '))).resolves.toEqual([item('كشري كبير', 'c'), item('كشري', 'c')])
    expect(calls[0]).toMatchObject({ method: 'POST', path: 'rpc/search_products', body: { p_center_id: 7, p_query: 'كشري' } })
  })

  it.each(['', ' ك ', 'كـَ'])('does not ask for less than two letters: "%s"', async (text) => {
    const { client, calls } = createStubClient({ body: [] })
    await expect(read(searchProductsQuery(client, 7, text))).resolves.toEqual([])
    expect(calls).toEqual([])
  })
})

const store = (id: string, more: Partial<StoreSummary> = {}): StoreSummary => ({ ...summary, id, hours: [], ...more }) as StoreSummary
const open = [{ weekday: 4, opensAt: '09:00', closesAt: '23:00' }]

describe('sortStores', () => {
  it('has the best open store first and new ones last, then what opens next, and paused stores at the end', () => {
    const stores = [
      store('paused', { isPaused: true, hours: open }),
      store('no-hours'),
      store('tomorrow', { hours: [{ weekday: 5, opensAt: '09:00', closesAt: '10:00' }], rating: 5 }),
      store('new', { hours: open, rating: null, ratingCount: 0 }),
      store('good', { hours: open, rating: 4.3 }),
      store('tonight', { hours: [{ weekday: 4, opensAt: '18:00', closesAt: '23:00' }], rating: 3 }),
      store('few-reviews', { hours: open, rating: 4.8, ratingCount: 3 }),
      store('best', { hours: open, rating: 4.8, ratingCount: 320 }),
    ]
    const sorted = sortStores(stores, now)
    expect(sorted.open.map(({ id }) => id)).toEqual(['best', 'few-reviews', 'good', 'new'])
    expect(sorted.closed.map(({ id }) => id)).toEqual(['tonight', 'tomorrow', 'no-hours', 'paused'])
  })
})

describe('hasOffer', () => {
  const offer = {
    id: 'f', target: 'order', product_id: null, category_id: null, discount_type: 'percent', percent: 10, amount_cents: null, min_order_cents: 100,
    starts_at: '2026-12-20T00:00:00Z', ends_at: '2026-12-30T00:00:00Z', weekdays: null, daily_from: '18:00:00', daily_to: '20:00:00',
    is_active: true, stopped_at: null,
  } as const
  it('waits for the hours of the offer', () => {
    expect(hasOffer(store('s', { offers: [offer] }), now)).toBe(false)
    expect(hasOffer(store('s', { offers: [offer] }), now + 4 * 3_600_000)).toBe(true)
    expect(hasOffer(store('s'), now)).toBe(false)
  })
})
