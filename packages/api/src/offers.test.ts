import { QueryClient } from '@tanstack/react-query'
import { expect, it, test } from 'vitest'

import { adminOffersQuery, deleteOffer, offersQuery, offerState, saveOffer, stopOffer } from './offers'
import { createStubClient } from './stub-client'

const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>

const NOW = Date.parse('2026-12-24T12:00:00Z')
const offer = { is_active: true, stopped_at: null, starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-31T00:00:00Z' }
test.each([
  ['running', {}],
  ['scheduled', { starts_at: '2026-12-25T00:00:00Z' }],
  ['ended', { ends_at: '2026-12-24T12:00:00Z', is_active: false }],
  ['off', { is_active: false }],
  ['stopped', { stopped_at: '2026-12-20T00:00:00Z', ends_at: '2026-12-22T00:00:00Z' }],
])('is %s', (state, more) => expect(offerState({ ...offer, ...more }, NOW)).toBe(state))

it('reads the offers of one store', async () => {
  const { client, calls } = createStubClient({ body: [{ id: 'o', ...offer }] })
  await expect(read(offersQuery(client, 's'))).resolves.toEqual([{ id: 'o', ...offer }])
  expect(calls[0]?.query).toMatchObject({ store_id: 'eq.s', order: 'created_at.desc,id.asc' })
})

it('tells an admin whose offers they are, and on what', async () => {
  const store = { name: 'مشويات', center: { id: 1, name_ar: 'القوصية', name_en: 'El Qusiya' } }
  const { client } = createStubClient({
    body: [
      { id: 'a', ...offer, store, product: { name: 'كفتة' }, category: null }, { id: 'b', ...offer, store, product: null, category: { name: 'فئة' } },
      { id: 'c', ...offer, store, product: null, category: null },
    ],
  })
  const offers = await read<{ targetName: string | null; storeName: string }[]>(adminOffersQuery(client))
  expect(offers.map(({ targetName }) => targetName)).toEqual(['كفتة', 'فئة', null])
  expect(offers[0]).toMatchObject({ storeName: 'مشويات', center: { nameEn: 'El Qusiya' } })
})

it('names the store of a new offer only', async () => {
  const { client, calls } = createStubClient({ body: { id: 'o' } })
  const values = { percent: 20 } as never
  await saveOffer(client, { storeId: 's', values })
  await saveOffer(client, { id: 'o', storeId: 's', values })
  await deleteOffer(client, 'o')
  expect(calls.map(({ method, body }) => [method, body])).toEqual([
    ['POST', { percent: 20, store_id: 's' }], ['PATCH', { percent: 20 }], ['DELETE', undefined],
  ])
  await stopOffer(client, 'o', true)
  expect(calls.at(-1)).toMatchObject({ path: 'rpc/stop_offer', body: { p_offer_id: 'o', p_stopped: true } })
})
