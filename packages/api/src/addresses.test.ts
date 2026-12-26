import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { addressesQuery, deleteAddress, saveAddress } from './addresses'
import { createStubClient } from './stub-client'

const row = {
  id: 'a', label: 'البيت', zone_id: 3, street: 'شارع الجيش', landmark: null, floor: null, phone: '+201012345678', latitude: 27.44, longitude: 30.81,
  zone: { id: 3, name_ar: 'الحمراء', name_en: 'El Hamra', center_id: 7 },
}
const address = {
  id: 'a', label: 'البيت', zoneId: 3, zone: { id: 3, nameAr: 'الحمراء', nameEn: 'El Hamra', centerId: 7 }, street: 'شارع الجيش', landmark: null,
  floor: null, phone: '+201012345678', location: { latitude: 27.44, longitude: 30.81 },
}
const values = {
  label: 'البيت', zone_id: 3, street: 'شارع الجيش', landmark: null, floor: null, phone: '+201012345678', latitude: 27.44, longitude: 30.81,
}

it('reads the addresses, the last one that was changed first', async () => {
  const { client, calls } = createStubClient({ body: [row, { ...row, id: 'b', zone: null, latitude: null, longitude: null }] })
  await expect(new QueryClient().fetchQuery(addressesQuery(client, 'user-1'))).resolves.toEqual([
    // An area that closed is hidden from customers.
    address, { ...address, id: 'b', zone: null, location: null },
  ])
  expect(calls[0]?.query).toMatchObject({ customer_id: 'eq.user-1', order: 'updated_at.desc,id.asc' })
})

it('adds and changes, and gives back what is stored now', async () => {
  const { client, calls } = createStubClient({ body: row })
  await expect(saveAddress(client, 'user-1', values)).resolves.toEqual(address)
  await saveAddress(client, 'user-1', values, 'a')
  expect(calls.map(({ method, query, body }) => [method, query.id, body])).toEqual([['POST', undefined, values], ['PATCH', 'eq.a', values]])
})

it('never saves the address of one person to the account of the next', async () => {
  const { client, calls } = createStubClient({ body: row }, 'user-2')
  await expect(saveAddress(client, 'user-1', values)).rejects.toMatchObject({ code: 'not_authenticated' })
  expect(calls).toEqual([])
})

it('deletes, and says when there was nothing to delete', async () => {
  const { client, calls } = createStubClient({ body: { id: 'a' } })
  await deleteAddress(client, 'a')
  expect(calls).toMatchObject([{ method: 'DELETE', path: 'customer_addresses', query: { id: 'eq.a' } }])
  const gone = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
  await expect(deleteAddress(gone.client, 'a')).rejects.toMatchObject({ code: 'not_allowed' })
})
