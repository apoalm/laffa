import { bannerSchema } from '@laffa/shared'
import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, test } from 'vitest'

import { bannersQuery, bannerState, bannerStoresQuery, deleteBanner, saveBanner } from './banners'
import { createStubClient } from './stub-client'

const values = bannerSchema.parse({
  titleAr: 'أ', titleEn: 'A', color: 'teal', inside: 'icon', icon: 'gift', target: 'section', sectionId: 1, centerId: null, from: '2026-12-24', isActive: true,
})

describe('banners', () => {
  it('are read in their order', async () => {
    const { client, calls } = createStubClient({ body: [{ id: 1 }] })
    await expect(new QueryClient().fetchQuery(bannersQuery(client))).resolves.toEqual([{ id: 1 }])
    expect(calls).toMatchObject([{ path: 'banners', query: { order: 'position.asc,id.asc' } }])
  })

  it('open only stores whose merchant works', async () => {
    const { client, calls } = createStubClient({ body: [{ id: 's-1', name: 'مشويات', center_id: 1 }] })
    await expect(new QueryClient().fetchQuery(bannerStoresQuery(client))).resolves.toEqual([{ id: 's-1', name: 'مشويات', centerId: 1 }])
    expect(calls).toMatchObject([{ path: 'stores', query: { 'merchant.status': 'eq.active', order: 'name.asc' } }])
  })

  it('are saved and deleted', async () => {
    const { client, calls } = createStubClient({ body: { id: 1 } })
    await saveBanner(client, { values, position: 4 })
    await saveBanner(client, { id: 1, values, position: 4 })
    await deleteBanner(client, 1)
    expect(calls).toMatchObject([
      { method: 'POST', body: { ...values, position: 4 } },
      { method: 'PATCH', query: { id: 'eq.1' }, body: values },
      { method: 'DELETE', query: { id: 'eq.1' } },
    ])
    expect(calls[1]?.body).not.toHaveProperty('position')
  })
})

describe('bannerState', () => {
  const now = Date.parse('2026-12-24T12:00:00Z')
  const banner = { is_active: true, starts_at: '2026-12-24T12:00:00Z', ends_at: null }
  test.each([
    [banner, 'running'],
    [{ ...banner, ends_at: '2026-12-24T12:00:01Z' }, 'running'],
    [{ ...banner, ends_at: '2026-12-24T12:00:00Z' }, 'ended'],
    [{ ...banner, starts_at: '2026-12-24T12:00:01Z' }, 'scheduled'],
    [{ ...banner, is_active: false }, 'off'],
    // Turning it on would not help, so the end says more.
    [{ is_active: false, starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-02T00:00:00Z' }, 'ended'],
  ])('%o is %s', (value, state) => expect(bannerState(value, now)).toBe(state))
})
