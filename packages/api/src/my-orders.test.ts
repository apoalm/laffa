import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { sentOrderQuery } from './my-orders'
import { createStubClient } from './stub-client'

const row = {
  number: 1042, store_name: 'مشويات', store_name_en: 'Grills', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  contact: { address_label: 'Home' }, payment: { cash_due_cents: 20_600 },
}

it('reads what a customer sees right after the order', async () => {
  const { client, calls } = createStubClient({ body: [row] })
  await expect(new QueryClient().fetchQuery(sentOrderQuery(client, 'order-1'))).resolves.toEqual({
    number: 1042, storeName: 'مشويات', storeNameEn: 'Grills', zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' }, addressLabel: 'Home', cashCents: 20_600,
  })
  expect(calls[0]).toMatchObject({ path: 'orders', query: { id: 'eq.order-1' } })
})

it('says that there is no such order', async () => {
  const { client } = createStubClient({ body: [] })
  await expect(new QueryClient().fetchQuery(sentOrderQuery(client, 'order-1'))).rejects.toMatchObject({ code: 'order_not_found' })
})
