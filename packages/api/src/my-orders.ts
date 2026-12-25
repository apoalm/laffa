import { AppError } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'

// The orders of a customer.

export const MY_ORDERS_KEY = ['my-orders']

export type SentOrder = {
  number: number
  storeName: string
  storeNameEn: string | null
  zone: { nameAr: string; nameEn: string }
  addressLabel: string | null
  cashCents: number | null
}

/** What a customer sees right after the order. */
export function sentOrderQuery(client: LaffaClient, orderId: string) {
  return queryOptions({
    queryKey: [...MY_ORDERS_KEY, 'sent', orderId],
    async queryFn(): Promise<SentOrder> {
      const { data } = await send(
        client
          .from('orders')
          .select(
            'number, store_name, store_name_en, zone_name_ar, zone_name_en, contact:order_contacts(address_label), payment:order_payments(cash_due_cents)',
          )
          .eq('id', orderId)
          .maybeSingle(),
      )
      if (!data) throw new AppError('order_not_found')
      return {
        number: data.number,
        storeName: data.store_name,
        storeNameEn: data.store_name_en,
        zone: { nameAr: data.zone_name_ar, nameEn: data.zone_name_en },
        addressLabel: data.contact?.address_label ?? null,
        cashCents: data.payment?.cash_due_cents ?? null,
      }
    },
  })
}
