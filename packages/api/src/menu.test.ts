import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import {
  categoriesQuery, deleteCategory, deleteProduct, productQuery, productsQuery, reorderMenu, saveCategory, saveProduct, setCategoryHidden,
  setProductAvailable,
} from './menu'
import { createStubClient } from './stub-client'

const item = (id: string) => ({
  id, category_id: 'c', name: 'كفتة', name_en: null, image_path: null, sale_unit: 'piece', price_cents: 12000, is_available: true,
})
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>

it('reads a menu of more items than one answer holds', async () => {
  const { client, calls } = createStubClient(({ query }) => ({
    body: Array.from({ length: query.offset === '0' ? 1000 : 3 }, (_, index) => item(`${query.offset}-${index}`)),
  }))
  await expect(read<unknown[]>(productsQuery(client, 's'))).resolves.toHaveLength(1003)
  expect(calls.map(({ query }) => [query.offset, query.limit, query.store_id])).toEqual([['0', '1000', 'eq.s'], ['1000', '1000', 'eq.s']])
  // A fixed order, or an item could be on two pages.
  expect(calls[0]?.query.order).toBe('category_id.asc,position.asc,id.asc')
})

it('reads hidden categories too', async () => {
  const { client } = createStubClient({ body: [{ id: 'c', name: 'رمضان', name_en: null, is_hidden: true, position: 2 }] })
  await expect(read(categoriesQuery(client, 's'))).resolves.toEqual([{ id: 'c', name: 'رمضان', nameEn: null, isHidden: true, position: 2 }])
})

it('reads an item with its options in their order', async () => {
  const option = (id: string, position: number) => ({ id, name: id, name_en: null, price_cents: 0, is_available: true, position })
  const { client } = createStubClient({
    body: {
      ...item('p'), description: null, requires_prescription: false, updated_at: '2026-12-24T10:00:00.123456+00:00',
      groups: [
        { id: 'extras', name: 'إضافات', name_en: null, min_select: 0, max_select: 2, position: 2, options: [option('b', 2), option('a', 1)] },
        { id: 'size', name: 'الحجم', name_en: 'Size', min_select: 1, max_select: 1, position: 1, options: [] },
      ],
    },
  })
  const product = await read<{ groups: { id: string; options: { id: string }[] }[] }>(productQuery(client, 'p'))
  expect(product.groups.map(({ id, options }) => [id, options.map((one) => one.id)])).toEqual([['size', []], ['extras', ['a', 'b']]])
})

it('says that an item is gone', async () => {
  const { client } = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
  await expect(read(productQuery(client, 'p'))).rejects.toMatchObject({ code: 'item_changed' })
})

it('saves an item in one call', async () => {
  const { client, calls } = createStubClient({ body: 'p' })
  const values = {
    imagePath: null, name: 'كفتة', nameEn: null, description: null, categoryId: 'c', unit: 'piece', price: 12000, isAvailable: true,
    requiresPrescription: false, groups: [],
  } as const
  await expect(saveProduct(client, { values: { ...values, groups: [] } })).resolves.toBe('p')
  await saveProduct(client, { old: { id: 'p', updatedAt: '2026-12-24T10:00:00.123456+00:00' }, values: { ...values, groups: [] } })
  expect(calls.map(({ path, body }) => [path, body])).toEqual(
    [[null, null], ['p', '2026-12-24T10:00:00.123456+00:00']].map(([p_id, p_updated_at]) => [
      'rpc/save_product',
      {
        p_id, p_updated_at, p_category_id: 'c', p_name: 'كفتة', p_name_en: null, p_description: null, p_image_path: null, p_sale_unit: 'piece',
        p_price_cents: 12000, p_is_available: true, p_requires_prescription: false, p_groups: [],
      },
    ]),
  )
})

it('writes the small changes directly', async () => {
  const { client, calls } = createStubClient({ body: { id: 'x' } })
  await setProductAvailable(client, 'p', false)
  await setCategoryHidden(client, 'c', true)
  await saveCategory(client, { storeId: 's', name: 'مشويات', nameEn: null, position: 3 })
  await saveCategory(client, { id: 'c', storeId: 's', name: 'مشويات', nameEn: 'Grills', position: 3 })
  await deleteProduct(client, 'p')
  expect(calls.map(({ method, path, body }) => [method, path, body])).toEqual([
    ['PATCH', 'products', { is_available: false }],
    ['PATCH', 'store_categories', { is_hidden: true }],
    ['POST', 'store_categories', { name: 'مشويات', name_en: null, store_id: 's', position: 3 }],
    ['PATCH', 'store_categories', { name: 'مشويات', name_en: 'Grills' }],
    ['DELETE', 'products', undefined],
  ])
  await reorderMenu(client, 'categories', ['b', 'a'])
  expect(calls.at(-1)).toMatchObject({ path: 'rpc/reorder_menu', body: { p_list: 'categories', p_ids: ['b', 'a'] } })
})

it('says why a category with items stays', async () => {
  const { client } = createStubClient({ status: 409, body: { code: '23503', message: 'still referenced' } })
  await expect(deleteCategory(client, 'c')).rejects.toMatchObject({ code: 'category_not_empty' })
})
