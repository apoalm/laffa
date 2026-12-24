import type { Database, Named } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne } from './client'
import { toNameRow, toNames } from './names'

export type CenterStatus = Database['public']['Enums']['center_status']

export type Zone = Named & {
  id: number
  feeCents: number
  /** Rough minutes to the customer. Null hides them. */
  minutes: number | null
  isActive: boolean
  position: number
}

export type Center = Named & {
  id: number
  governorateId: number
  status: CenterStatus
  position: number
  maxOrderCents: number
  maxOpenOrders: number
  maxNowJobs: number
  zones: Zone[]
  /** The sections that are open in the center. */
  sectionIds: number[]
}

export type Governorate = Named & { id: number; position: number; centers: Center[] }

type Ordered = { id: number; position: number }
const byPosition = (a: Ordered, b: Ordered) => a.position - b.position || a.id - b.id

export const PLACES_KEY = ['places']

/**
 * Every governorate with its centers and their zones. RLS decides what is in it: an admin gets
 * everything, and everybody else only centers that are not hidden, and zones that are open.
 */
export function placesQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: PLACES_KEY,
    async queryFn(): Promise<Governorate[]> {
      const { data } = await send(
        client
          .from('governorates')
          .select(
            `id, name_ar, name_en, position,
             centers(id, governorate_id, name_ar, name_en, status, position, max_order_cents, max_open_orders_per_driver,
               max_open_now_jobs, zones(id, name_ar, name_en, delivery_fee_cents, delivery_minutes, is_active, position),
               center_sections(section_id))`,
          )
          .order('position')
          .order('id'),
      )
      return (data ?? []).map(({ centers, ...governorate }) => ({
        id: governorate.id,
        ...toNames(governorate),
        position: governorate.position,
        centers: centers
          .map((center) => ({
            id: center.id,
            governorateId: center.governorate_id,
            ...toNames(center),
            status: center.status,
            position: center.position,
            maxOrderCents: center.max_order_cents,
            maxOpenOrders: center.max_open_orders_per_driver,
            maxNowJobs: center.max_open_now_jobs,
            zones: center.zones
              .map((zone) => ({
                id: zone.id,
                ...toNames(zone),
                feeCents: zone.delivery_fee_cents,
                minutes: zone.delivery_minutes,
                isActive: zone.is_active,
                position: zone.position,
              }))
              .sort(byPosition),
            sectionIds: center.center_sections.map((link) => link.section_id),
          }))
          .sort(byPosition),
      }))
    },
  })
}

// Without an id a row is new, and gets the position. A row that exists keeps its own.

export async function saveGovernorate(client: LaffaClient, item: Named & { id?: number; position: number }): Promise<number> {
  const table = client.from('governorates')
  const names = toNameRow(item)
  const request = item.id === undefined ? table.insert({ ...names, position: item.position }) : table.update(names).eq('id', item.id)
  return (await sendOne(request.select('id').single())).id
}

export async function saveCenter(
  client: LaffaClient,
  item: Named & { id?: number; governorateId: number; position: number },
): Promise<number> {
  const table = client.from('centers')
  const names = toNameRow(item)
  const request =
    item.id === undefined
      ? table.insert({ ...names, governorate_id: item.governorateId, position: item.position })
      : table.update(names).eq('id', item.id)
  return (await sendOne(request.select('id').single())).id
}

export async function saveCenterLimits(
  client: LaffaClient,
  id: number,
  limits: { maxOrder: number; maxOpenOrders: number; maxNowJobs: number },
): Promise<void> {
  const row = {
    max_order_cents: limits.maxOrder,
    max_open_orders_per_driver: limits.maxOpenOrders,
    max_open_now_jobs: limits.maxNowJobs,
  }
  await sendOne(client.from('centers').update(row).eq('id', id).select('id').single())
}

/** Opening a center without an open zone rejects with "center_needs_zone". So does closing its last zone, below. */
export async function setCenterStatus(client: LaffaClient, id: number, status: CenterStatus): Promise<void> {
  await sendOne(client.from('centers').update({ status }).eq('id', id).select('id').single())
}

export async function saveZone(
  client: LaffaClient,
  zone: Named & { id?: number; centerId: number; fee: number; minutes: number | null; position: number },
): Promise<void> {
  const table = client.from('zones')
  const row = { ...toNameRow(zone), delivery_fee_cents: zone.fee, delivery_minutes: zone.minutes }
  const request =
    zone.id === undefined
      ? table.insert({ ...row, center_id: zone.centerId, position: zone.position })
      : table.update(row).eq('id', zone.id)
  await sendOne(request.select('id').single())
}

export async function setZoneOpen(client: LaffaClient, id: number, isActive: boolean): Promise<void> {
  await sendOne(client.from('zones').update({ is_active: isActive }).eq('id', id).select('id').single())
}

export async function setCenterSection(
  client: LaffaClient,
  { centerId, sectionId, isOpen }: { centerId: number; sectionId: number; isOpen: boolean },
): Promise<void> {
  const table = client.from('center_sections')
  const request = isOpen
    ? table.upsert({ center_id: centerId, section_id: sectionId })
    : table.delete().eq('center_id', centerId).eq('section_id', sectionId)
  await sendOne(request.select('section_id').single())
}
