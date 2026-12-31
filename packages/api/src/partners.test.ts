import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { partnerQuery, partnersQuery, reviewPartner, setAccountStatus, setPartnerTerms, waitingCountQuery } from './partners'
import { createStubClient } from './stub-client'

const center = { id: 1, name_ar: 'القوصية', name_en: 'El Qusiya' }
const SENT = '2026-12-24T10:00:00.123456+00:00'
const merchant = {
  submitted_at: SENT,
  profile: {
    id: 'p-1', role: 'merchant', status: 'pending', full_name: 'منى', store: { name: 'مشويات', center }, driver: null, craftsman: null,
  },
}
const queries = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('partnersQuery', () => {
  it('reads those who wait, the oldest first', async () => {
    const { client, calls } = createStubClient({ body: [merchant] })
    const { pages } = await queries().fetchInfiniteQuery(partnersQuery(client, 'waiting'))
    expect(pages).toEqual([[
      { id: 'p-1', role: 'merchant', name: 'منى', storeName: 'مشويات', submittedAt: SENT, center: { id: 1, nameAr: 'القوصية', nameEn: 'El Qusiya' } },
    ]])
    expect(calls).toMatchObject([{
      method: 'GET', path: 'partner_applications',
      query: { 'profile.status': 'eq.pending', 'profile.deleted_at': 'is.null', reviewed_at: 'is.null', order: 'submitted_at.asc', limit: '30' },
    }])
  })

  it.each(['active', 'rejected', 'suspended'] as const)('reads the %s ones, the newest first', async (tab) => {
    const { client, calls } = createStubClient({ body: [] })
    await queries().fetchInfiniteQuery(partnersQuery(client, tab))
    expect(calls[0]?.query).toMatchObject({ 'profile.status': `eq.${tab}`, order: 'submitted_at.desc' })
    expect(calls[0]?.query).not.toHaveProperty('reviewed_at')
  })

  it.each([['waiting', 'gt'], ['active', 'lt']] as const)('goes on in %s after the last one', async (tab, after) => {
    const { client, calls } = createStubClient({ body: Array.from({ length: 30 }, () => merchant) })
    const query = partnersQuery(client, tab)
    await queries().fetchInfiniteQuery({ ...query, pages: 2 })
    expect(calls[1]?.query.submitted_at).toBe(`${after}.${SENT}`)
  })

  it('ends with a page that is not full', () => {
    const { getNextPageParam } = partnersQuery(createStubClient().client, 'waiting')
    expect(getNextPageParam([], [], null, [])).toBeNull()
  })
})

describe('partnerQuery', () => {
  const profile = {
    id: 'p-1', role: 'craftsman', status: 'active', full_name: 'علي', phone: '+201000000003', store: null, driver: null,
    craftsman: {
      center: { ...center, governorate: { name_ar: 'أسيوط', name_en: 'Assiut' } }, photo_path: 'craftsman_photo/1.webp', completed_jobs: 128, trades: [{ trade: { id: 4, name_ar: 'سباك', name_en: 'Plumber' } }],
      subscription: { ends_at: '2027-02-24T22:00:00+00:00', status: 'trial' },
    },
    application: {
      submitted_at: SENT, rejection_reason: null, id_card_front_path: 'id_card/1.webp', id_card_back_path: 'id_card/2.webp', selfie_path: 'selfie/1.webp',
    },
  }

  it('reads one partner with everything an admin decides about', async () => {
    const { client, calls } = createStubClient({ body: profile })
    await expect(queries().fetchQuery(partnerQuery(client, 'p-1'))).resolves.toEqual({
      id: 'p-1', role: 'craftsman', status: 'active', name: 'علي', phone: '+201000000003', submittedAt: SENT, rejectionReason: null,
      center: { id: 1, nameAr: 'القوصية', nameEn: 'El Qusiya' }, governorate: { nameAr: 'أسيوط', nameEn: 'Assiut' }, store: null, trades: [{ id: 4, nameAr: 'سباك', nameEn: 'Plumber' }],
      freeUntil: '2027-02-24T22:00:00+00:00', photos: { front: 'id_card/1.webp', back: 'id_card/2.webp', selfie: 'selfie/1.webp' },
      publicPhoto: 'craftsman_photo/1.webp', craftsman: { jobs: 128, subscription: { status: 'trial', endsAt: '2027-02-24T22:00:00+00:00' } },
    })
    expect(calls).toMatchObject([{ path: 'profiles', query: { id: 'eq.p-1' } }])
  })

  it('reads the store of a merchant, who has no photos', async () => {
    const store = {
      name: 'مشويات', phone: '0882345678', address: 'شارع الجيش', center: { ...center, governorate: { name_ar: 'أسيوط', name_en: 'Assiut' } }, section: { id: 2, name_ar: 'مطاعم', name_en: 'Restaurants' },
      zone: { id: 3, name_ar: 'الحمراء', name_en: 'El Hamra' }, terms: { commission_bps: 1250 },
    }
    const application = { ...profile.application, id_card_front_path: null, id_card_back_path: null, selfie_path: null }
    const { client } = createStubClient({ body: { ...profile, role: 'merchant', store, craftsman: null, application } })
    await expect(queries().fetchQuery(partnerQuery(client, 'p-1'))).resolves.toMatchObject({
      store: {
        name: 'مشويات', phone: '0882345678', address: 'شارع الجيش', section: { id: 2, nameAr: 'مطاعم' }, zone: { id: 3, nameEn: 'El Hamra' }, commissionBps: 1250,
      },
      trades: [], freeUntil: null, photos: null,
    })
  })

  it('says that nobody is there', async () => {
    const { client } = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
    await expect(queries().fetchQuery(partnerQuery(client, 'p-9'))).rejects.toMatchObject({ code: 'partner_not_found' })
  })
})

it('counts those who wait, without reading them', async () => {
  const { client, calls } = createStubClient({ headers: { 'content-range': '*/4' } })
  const query = waitingCountQuery(client)
  await expect(queries().fetchQuery(query)).resolves.toBe(4)
  expect(calls).toMatchObject([{ method: 'HEAD', query: { reviewed_at: 'is.null', 'profile.status': 'eq.pending' } }])
  expect(query.refetchInterval).toBe(60_000)
  // The list that is open next to the number stays the same as it.
  expect(partnersQuery(client, 'waiting').refetchInterval).toBe(60_000)
  expect(partnersQuery(client, 'active').refetchInterval).toBe(false)
})

describe('decisions', () => {
  it('sends the time of the application as it came, to the last digit', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await reviewPartner(client, { id: 'p-1', submittedAt: SENT, approve: true })
    await reviewPartner(client, { id: 'p-1', submittedAt: SENT, approve: false, reason: 'السبب' })
    expect(calls).toMatchObject([
      { path: 'rpc/review_partner', body: { p_profile_id: 'p-1', p_submitted_at: SENT, p_approve: true } },
      { path: 'rpc/review_partner', body: { p_profile_id: 'p-1', p_submitted_at: SENT, p_approve: false, p_reason: 'السبب' } },
    ])
  })

  it('sends terms, and leaves out what is empty', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await setPartnerTerms(client, 'p-1', { centerId: 1, zoneId: 3, commissionBps: 0 })
    await setPartnerTerms(client, 'p-2', { centerId: 1, freeUntil: null })
    expect(calls.map((call) => call.body)).toEqual([
      { p_profile_id: 'p-1', p_center_id: 1, p_zone_id: 3, p_commission_bps: 0 },
      { p_profile_id: 'p-2', p_center_id: 1 },
    ])
  })

  it('suspends', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await setAccountStatus(client, 'p-1', 'suspended')
    expect(calls).toMatchObject([{ path: 'rpc/set_account_status', body: { p_profile_id: 'p-1', p_status: 'suspended' } }])
  })
})
