import type { AddressValues, Database } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, requireUser, send, sendOne } from './client'
import { CHOICE, type Choice, toChoice } from './names'

type Row = Database['public']['Tables']['customer_addresses']['Row']

export type Address = Pick<Row, 'id' | 'label' | 'street' | 'landmark' | 'floor' | 'phone'> & {
  zoneId: number
  /** Null if it closed, or its town did: customers do not see those. */
  zone: (Choice & { centerId: number }) | null
  location: { latitude: number; longitude: number } | null
}

export const ADDRESSES_KEY = ['addresses']

const COLUMNS = `id, label, zone_id, street, landmark, floor, phone, latitude, longitude, zone:zones(${CHOICE}, center_id)` as const
type AddressRow = Omit<Row, 'customer_id' | 'created_at' | 'updated_at'> & {
  zone: { id: number; name_ar: string; name_en: string; center_id: number } | null
}

const toAddress = (row: AddressRow): Address => ({
  id: row.id,
  label: row.label,
  zoneId: row.zone_id,
  zone: row.zone && { ...toChoice(row.zone), centerId: row.zone.center_id },
  street: row.street,
  landmark: row.landmark,
  floor: row.floor,
  phone: row.phone,
  location: row.latitude === null || row.longitude === null ? null : { latitude: row.latitude, longitude: row.longitude },
})

/** The addresses of a customer. The one they changed last is first. */
export function addressesQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: [...ADDRESSES_KEY, userId],
    async queryFn(): Promise<Address[]> {
      const { data } = await send(
        client.from('customer_addresses').select(COLUMNS).eq('customer_id', userId).order('updated_at', { ascending: false }).order('id'),
      )
      return (data ?? []).map(toAddress)
    },
  })
}

/** Without an id it is new. */
export async function saveAddress(client: LaffaClient, userId: string, values: AddressValues, id?: string): Promise<Address> {
  await requireUser(client, userId)
  const table = client.from('customer_addresses')
  const request = id === undefined ? table.insert(values) : table.update(values).eq('id', id)
  return toAddress(await sendOne(request.select(COLUMNS).single()))
}

/** Orders keep their own copy. */
export async function deleteAddress(client: LaffaClient, id: string): Promise<void> {
  await sendOne(client.from('customer_addresses').delete().eq('id', id).select('id').single())
}
