import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { placesQuery, saveCenter, saveCenterLimits, saveGovernorate, saveZone, setCenterSection, setCenterStatus, setZoneOpen } from './places'
import { createStubClient } from './stub-client'

const names = { nameAr: 'مركز', nameEn: 'Center' }
const raw = { name_ar: 'مركز', name_en: 'Center' }

it('reads every place in its order', async () => {
  const zone = (id: number, position: number) => ({ id, ...raw, delivery_fee_cents: 1500, delivery_minutes: null, is_active: true, position })
  const center = (id: number, position: number) => ({
    id, governorate_id: 1, ...raw, status: 'active', position, max_order_cents: 100000, max_open_orders_per_driver: 2, max_open_now_jobs: 1,
    zones: [zone(12, 2), zone(13, 1), zone(11, 1)], center_sections: [{ section_id: 7 }],
  })
  const { client, calls } = createStubClient({ body: [{ id: 1, ...raw, position: 1, centers: [center(6, 2), center(5, 1)] }] })
  const places = await new QueryClient().fetchQuery(placesQuery(client))
  expect(places).toMatchObject([{ id: 1, nameAr: 'مركز', centers: [{ id: 5 }, { id: 6 }] }])
  expect(places[0]?.centers[0]).toEqual({
    id: 5, governorateId: 1, ...names, status: 'active', position: 1, maxOrderCents: 100000, maxOpenOrders: 2, maxNowJobs: 1, sectionIds: [7],
    zones: [11, 13, 12].map((id) => ({ id, ...names, feeCents: 1500, minutes: null, isActive: true, position: id === 12 ? 2 : 1 })),
  })
  expect(calls).toMatchObject([{ path: 'governorates', query: { order: 'position.asc,id.asc' } }])
})

describe('writes', () => {
  it('adds without a slug, and changes only what the form has', async () => {
    const { client, calls } = createStubClient({ status: 201, body: { id: 9 } })
    await expect(saveGovernorate(client, { ...names, position: 3 })).resolves.toBe(9)
    await saveGovernorate(client, { id: 2, ...names, position: 3 })
    await saveCenter(client, { governorateId: 1, ...names, position: 4 })
    await saveCenter(client, { id: 5, governorateId: 1, ...names, position: 4 })
    await saveZone(client, { centerId: 5, ...names, fee: 2000, minutes: null, position: 1 })
    await saveZone(client, { id: 8, centerId: 5, ...names, fee: 0, minutes: 10, position: 1 })
    expect(calls.map(({ method, path, query, body }) => [method, path, query.id, body])).toEqual([
      ['POST', 'governorates', undefined, { ...raw, position: 3 }],
      ['PATCH', 'governorates', 'eq.2', raw],
      ['POST', 'centers', undefined, { ...raw, governorate_id: 1, position: 4 }],
      ['PATCH', 'centers', 'eq.5', raw],
      ['POST', 'zones', undefined, { ...raw, center_id: 5, delivery_fee_cents: 2000, delivery_minutes: null, position: 1 }],
      ['PATCH', 'zones', 'eq.8', { ...raw, delivery_fee_cents: 0, delivery_minutes: 10 }],
    ])
  })

  it('changes one thing at a time', async () => {
    const { client, calls } = createStubClient({ body: { id: 1 } })
    await setCenterStatus(client, 5, 'active')
    await saveCenterLimits(client, 5, { maxOrder: 50000, maxOpenOrders: 3, maxNowJobs: 1 })
    await setZoneOpen(client, 8, false)
    await setCenterSection(client, { centerId: 5, sectionId: 7, isOpen: true })
    await setCenterSection(client, { centerId: 5, sectionId: 7, isOpen: false })
    expect(calls).toMatchObject([
      { method: 'PATCH', path: 'centers', body: { status: 'active' } },
      { method: 'PATCH', path: 'centers', body: { max_order_cents: 50000, max_open_orders_per_driver: 3, max_open_now_jobs: 1 } },
      { method: 'PATCH', path: 'zones', query: { id: 'eq.8' }, body: { is_active: false } },
      { method: 'POST', path: 'center_sections', body: { center_id: 5, section_id: 7 } },
      { method: 'DELETE', path: 'center_sections', query: { center_id: 'eq.5', section_id: 'eq.7' } },
    ])
  })

  it('tells an admin who is none any more that nothing was saved', async () => {
    const { client } = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
    for (const write of [
      () => saveGovernorate(client, { id: 1, ...names, position: 1 }),
      () => setCenterStatus(client, 5, 'active'),
      () => setZoneOpen(client, 8, false),
      () => setCenterSection(client, { centerId: 5, sectionId: 7, isOpen: false }),
    ]) await expect(write()).rejects.toMatchObject({ code: 'not_allowed' })
  })
})
