import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { reorder, saveSection, saveTrade, sectionsQuery, tradesQuery } from './catalog'
import { createStubClient } from './stub-client'

const names = { nameAr: 'كتب', nameEn: 'Books' }
const raw = { name_ar: 'كتب', name_en: 'Books' }

it('reads sections and trades in their order', async () => {
  const section = { id: 1, slug: 'books', ...raw, kind: 'products', color: 'teal', icon: 'book-open', is_returnable: true, allows_prescription: true, is_active: true, position: 1 }
  const sections = createStubClient({ body: [section] })
  await expect(new QueryClient().fetchQuery(sectionsQuery(sections.client))).resolves.toEqual([
    { id: 1, slug: 'books', ...names, kind: 'products', color: 'teal', icon: 'book-open', isReturnable: true, allowsPrescription: true, isActive: true, position: 1 },
  ])
  const trades = createStubClient({ body: [{ id: 2, ...raw, icon: 'leaf', is_active: false, position: 1 }] })
  await expect(new QueryClient().fetchQuery(tradesQuery(trades.client))).resolves.toEqual([
    { id: 2, ...names, icon: 'leaf', isActive: false, position: 1 },
  ])
  for (const { calls } of [sections, trades]) expect(calls[0]?.query.order).toBe('position.asc,id.asc')
})

it('sends the kind of a section only when it is new', async () => {
  const { client, calls } = createStubClient({ body: { id: 1 } })
  const section = { ...names, kind: 'service', color: 'teal', icon: 'wrench', isReturnable: null, allowsPrescription: false, isActive: true, position: 11 } as const
  const row = { ...raw, color: 'teal', icon: 'wrench', is_returnable: null, allows_prescription: false, is_active: true }
  await saveSection(client, section)
  await saveSection(client, { ...section, id: 1 })
  await saveTrade(client, { ...names, icon: 'leaf', isActive: true, position: 9 })
  await saveTrade(client, { ...names, id: 2, icon: 'leaf', isActive: true, position: 9 })
  const trade = { ...raw, icon: 'leaf', is_active: true }
  expect(calls.map(({ method, body }) => [method, body])).toEqual([
    ['POST', { ...row, kind: 'service', position: 11 }], ['PATCH', row], ['POST', { ...trade, position: 9 }], ['PATCH', trade],
  ])
})

it('saves an order as a whole', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await reorder(client, 'trades', [3, 1, 2])
  expect(calls).toMatchObject([{ path: 'rpc/reorder', body: { p_list: 'trades', p_ids: [3, 1, 2] } }])
})
