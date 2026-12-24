import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { changePartnerRole, myApplicationQuery, submitApplication } from './application'
import { createStubClient } from './stub-client'

const read = (client: Parameters<typeof myApplicationQuery>[0]) =>
  new QueryClient().fetchQuery({ ...myApplicationQuery(client, 'user-1'), retry: false })

const row = {
  submitted_at: '2026-12-24T10:00:00.123456+00:00', reviewed_at: null, rejection_reason: null, center_id: 1, section_id: null,
  zone_id: null, store_name: null, store_phone: null, store_address: null, trade_ids: [4], id_card_front_path: 'id_card/1.webp',
  id_card_back_path: 'id_card/2.webp', selfie_path: 'selfie/1.webp', photo_path: 'craftsman_photo/1.webp',
}

describe('myApplicationQuery', () => {
  it('reads what was sent, and leaves out what another role would send', async () => {
    const { client, calls } = createStubClient({ body: [row] })
    await expect(read(client)).resolves.toEqual({
      isWaiting: true,
      rejectionReason: null,
      values: {
        centerId: 1, tradeIds: [4], frontPath: 'id_card/1.webp', backPath: 'id_card/2.webp', selfiePath: 'selfie/1.webp',
        photoPath: 'craftsman_photo/1.webp',
      },
    })
    expect(calls).toMatchObject([{ method: 'POST', path: 'rpc/my_partner_application' }])
  })

  it('knows a rejected one from one that waits', async () => {
    const { client } = createStubClient({ body: [{ ...row, reviewed_at: row.submitted_at, rejection_reason: 'السبب' }] })
    await expect(read(client)).resolves.toMatchObject({ isWaiting: false, rejectionReason: 'السبب' })
  })

  it('is null before the first application', async () => {
    await expect(read(createStubClient({ body: [] }).client)).resolves.toBeNull()
  })
})

describe('submitApplication', () => {
  it('sends the fields of the role', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await submitApplication(client, 'user-1', {
      centerId: 1, sectionId: 2, zoneId: 3, storeName: 'مشويات', storePhone: '0882345678', storeAddress: 'شارع الجيش',
    })
    expect(calls).toEqual([{
      method: 'POST', path: 'rpc/submit_partner_application', query: {},
      body: {
        p_center_id: 1, p_section_id: 2, p_zone_id: 3, p_store_name: 'مشويات', p_store_phone: '0882345678', p_store_address: 'شارع الجيش',
      },
    }])
  })

  it('sends the photos and the trades', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await submitApplication(client, 'user-1', { centerId: 1, tradeIds: [4], frontPath: 'a', backPath: 'b', selfiePath: 'c', photoPath: 'd' })
    expect(calls[0]?.body).toEqual({
      p_center_id: 1, p_trade_ids: [4], p_id_card_front_path: 'a', p_id_card_back_path: 'b', p_selfie_path: 'c', p_photo_path: 'd',
    })
  })

  it('takes an application that already waits for success, since the answer to the first try may be lost', async () => {
    const { client } = createStubClient({ status: 400, body: { code: 'P0001', message: 'application_under_review' } })
    await expect(submitApplication(client, 'user-1', { centerId: 1 })).resolves.toBeUndefined()
  })

  it('passes on what the database refuses', async () => {
    const { client } = createStubClient({ status: 400, body: { code: 'P0001', message: 'zone_not_available' } })
    await expect(submitApplication(client, 'user-1', { centerId: 1 })).rejects.toMatchObject({ code: 'zone_not_available' })
  })
})

it('sends nothing for an account that has left', async () => {
  const { client, calls } = createStubClient({ status: 204 }, 'user-2')
  await expect(submitApplication(client, 'user-1', { centerId: 1 })).rejects.toMatchObject({ code: 'not_authenticated' })
  await expect(changePartnerRole(client, 'user-1', 'driver')).rejects.toMatchObject({ code: 'not_authenticated' })
  expect(calls).toEqual([])
})

it('changes the role', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await changePartnerRole(client, 'user-1', 'driver')
  expect(calls).toMatchObject([{ path: 'rpc/change_partner_role', body: { p_role: 'driver' } }])
})
