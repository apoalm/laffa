import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { myStoreQuery, openZonesQuery, saveMyName, saveStoreDetails, saveStoreHours, setStorePaused } from './my-store'
import { createStubClient } from './stub-client'

const names = { name_ar: 'القوصية', name_en: 'El Qusiya' }
const row = {
  id: 's', name: 'مشويات', name_en: null, description: null, description_en: null, phone: '01000000001', address: 'شارع الجيش',
  logo_path: null, cover_path: 'store_cover/1.webp', min_order_cents: 5000, is_paused: false, zone_id: 3, center_id: 1,
  center: { id: 1, ...names }, section: { id: 4, ...names, icon: 'pill', color: 'teal', allows_prescription: true },
  hours: [{ weekday: 6, opens_at: '13:00:00', closes_at: '00:00:00' }],
}
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>

it('reads the store of this merchant, and not one of those that customers see', async () => {
  const { client, calls } = createStubClient({ body: row })
  await expect(read(myStoreQuery(client, 'user-1'))).resolves.toMatchObject({
    id: 's', coverPath: 'store_cover/1.webp', minOrderCents: 5000, center: { id: 1, nameEn: 'El Qusiya' },
    section: { icon: 'pill', allowsPrescription: true }, hours: [{ weekday: 6, opensAt: '13:00', closesAt: '00:00' }],
  })
  expect(calls[0]?.query.merchant_id).toBe('eq.user-1')
})

it('still has the store if an admin hid its center or its section', async () => {
  const { client } = createStubClient({ body: { ...row, center: null, section: null } })
  await expect(read(myStoreQuery(client, 'user-1'))).resolves.toMatchObject({ id: 's', center: null, section: null })
})

it('offers the open zones of the center', async () => {
  const { client, calls } = createStubClient({ body: [{ id: 3, ...names }] })
  await expect(read(openZonesQuery(client, 1))).resolves.toEqual([{ id: 3, nameAr: 'القوصية', nameEn: 'El Qusiya' }])
  expect(calls[0]?.query).toMatchObject({ center_id: 'eq.1', is_active: 'eq.true' })
})

it('sends the week as a whole', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await saveStoreHours(client, [{ weekday: 6, opensAt: '13:00', closesAt: '02:00' }])
  expect(calls).toMatchObject([
    { path: 'rpc/save_store_hours', body: { p_hours: [{ weekday: 6, opens_at: '13:00', closes_at: '02:00' }] } },
  ])
})

it('says so when a write reached no row', async () => {
  const { client, calls } = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
  await expect(setStorePaused(client, 's', true)).rejects.toMatchObject({ code: 'not_allowed' })
  await expect(saveMyName(client, 'user-1', 'منى')).rejects.toMatchObject({ code: 'not_allowed' })
  await expect(saveStoreDetails(client, 's', { name: 'محل' } as never)).rejects.toMatchObject({ code: 'not_allowed' })
  expect(calls.map(({ path, query, body }) => [path, query.id, body])).toEqual([
    ['stores', 'eq.s', { is_paused: true }], ['profiles', 'eq.user-1', { full_name: 'منى' }], ['stores', 'eq.s', { name: 'محل' }],
  ])
})
