import type { Database, DayHours, storeDetailsSchema } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne } from './client'
import { CHOICE, type Choice, toChoice } from './names'

type StoreDetails = ReturnType<typeof storeDetailsSchema.parse>

export type MyStore = {
  id: string
  name: string
  nameEn: string | null
  description: string | null
  descriptionEn: string | null
  phone: string
  address: string
  logoPath: string | null
  coverPath: string | null
  minOrderCents: number
  isPaused: boolean
  zoneId: number
  centerId: number
  /** Null if an admin hid it. The store itself is still there. */
  center: Choice | null
  /** The largest order that its town takes. Null with the center. */
  maxOrderCents: number | null
  section: (Choice & { icon: string; color: Database['public']['Enums']['brand_color']; allowsPrescription: boolean }) | null
  hours: DayHours[]
  /** The average of the stars, null until somebody gave some. */
  rating: number | null
  ratingCount: number
}

export const MY_STORE_KEY = ['my-store']

/** The store of the merchant who is signed in. RLS shows them the stores of others too, as it does to customers. */
export function myStoreQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: MY_STORE_KEY,
    async queryFn(): Promise<MyStore> {
      const row = await sendOne(
        client
          .from('stores')
          .select(
            `id, name, name_en, description, description_en, phone, address, logo_path, cover_path, min_order_cents, is_paused, rating_avg, rating_count,
             zone_id, center_id, center:centers(${CHOICE}, max_order_cents), section:sections(${CHOICE}, icon, color, allows_prescription),
             hours:store_hours(weekday, opens_at, closes_at)`,
          )
          .eq('merchant_id', userId)
          .single(),
      )
      // The types do not know that RLS may hide them.
      const center = row.center as typeof row.center | null
      const section = row.section as typeof row.section | null
      return {
        id: row.id,
        name: row.name,
        nameEn: row.name_en,
        description: row.description,
        descriptionEn: row.description_en,
        phone: row.phone,
        address: row.address,
        logoPath: row.logo_path,
        coverPath: row.cover_path,
        minOrderCents: row.min_order_cents,
        isPaused: row.is_paused,
        zoneId: row.zone_id,
        centerId: row.center_id,
        center: center && toChoice(center),
        maxOrderCents: center?.max_order_cents ?? null,
        rating: row.rating_avg,
        ratingCount: row.rating_count,
        section: section && {
          ...toChoice(section),
          icon: section.icon,
          color: section.color,
          allowsPrescription: section.allows_prescription,
        },
        hours: row.hours.map((day) => ({
          weekday: day.weekday,
          opensAt: day.opens_at.slice(0, 5),
          closesAt: day.closes_at.slice(0, 5),
        })),
      }
    },
  })
}

/** The zones of a center that are open. */
export function openZonesQuery(client: LaffaClient, centerId: number) {
  return queryOptions({
    queryKey: ['open-zones', centerId],
    async queryFn(): Promise<Choice[]> {
      const { data } = await send(
        client.from('zones').select(CHOICE).eq('center_id', centerId).eq('is_active', true).order('position').order('id'),
      )
      return (data ?? []).map(toChoice)
    },
  })
}

export async function saveStoreDetails(client: LaffaClient, id: string, details: StoreDetails): Promise<void> {
  await sendOne(client.from('stores').update(details).eq('id', id).select('id').single())
}

/** Closes the store for now, whatever its hours say, or lets the hours count again. */
export async function setStorePaused(client: LaffaClient, id: string, isPaused: boolean): Promise<void> {
  await sendOne(client.from('stores').update({ is_paused: isPaused }).eq('id', id).select('id').single())
}

/** Sets the whole week. A day that is missing is a day off. */
export async function saveStoreHours(client: LaffaClient, hours: readonly DayHours[]): Promise<void> {
  const rows = hours.map((day) => ({ weekday: day.weekday, opens_at: day.opensAt, closes_at: day.closesAt }))
  await send(client.rpc('save_store_hours', { p_hours: rows }))
}

export async function saveMyName(client: LaffaClient, userId: string, name: string): Promise<void> {
  await sendOne(client.from('profiles').update({ full_name: name }).eq('id', userId).select('id').single())
}
