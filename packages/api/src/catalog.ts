import type { Database, Named } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne } from './client'
import { toNameRow, toNames } from './names'

type Enums = Database['public']['Enums']

export type Section = Named & {
  id: number
  /** Its name in a link. The database makes it once. */
  slug: string
  kind: Enums['section_kind']
  color: Enums['brand_color']
  icon: string
  /** Null for a service. */
  isReturnable: boolean | null
  /** Its merchants can mark an item as needing a prescription. */
  allowsPrescription: boolean
  isActive: boolean
  position: number
}

export type Trade = Named & { id: number; icon: string; isActive: boolean; position: number }

export const SECTIONS_KEY = ['sections']
export const TRADES_KEY = ['trades']

/** Every section for an admin, and the visible ones for everybody else. */
export function sectionsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: SECTIONS_KEY,
    async queryFn(): Promise<Section[]> {
      const { data } = await send(
        client
          .from('sections')
          .select('id, slug, name_ar, name_en, kind, color, icon, is_returnable, allows_prescription, is_active, position')
          .order('position')
          .order('id'),
      )
      return (data ?? []).map((row) => ({
        id: row.id,
        slug: row.slug,
        ...toNames(row),
        kind: row.kind,
        color: row.color,
        icon: row.icon,
        isReturnable: row.is_returnable,
        allowsPrescription: row.allows_prescription,
        isActive: row.is_active,
        position: row.position,
      }))
    },
  })
}

/** Every trade for an admin, and the visible ones for everybody else. */
export function tradesQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: TRADES_KEY,
    async queryFn(): Promise<Trade[]> {
      const { data } = await send(
        client.from('trades').select('id, name_ar, name_en, icon, is_active, position').order('position').order('id'),
      )
      return (data ?? []).map((row) => ({
        id: row.id,
        ...toNames(row),
        icon: row.icon,
        isActive: row.is_active,
        position: row.position,
      }))
    },
  })
}

type New<T> = Omit<T, 'id'> & { id?: number }

// Without an id a row is new, and gets the position. A row that exists keeps its own.

/** The kind counts only for a new section: stores depend on it. Returns the id. */
export async function saveSection(client: LaffaClient, section: New<Omit<Section, 'slug'>>): Promise<number> {
  const table = client.from('sections')
  const row = {
    ...toNameRow(section),
    color: section.color,
    icon: section.icon,
    is_returnable: section.isReturnable,
    allows_prescription: section.allowsPrescription,
    is_active: section.isActive,
  }
  const request =
    section.id === undefined
      ? table.insert({ ...row, kind: section.kind, position: section.position })
      : table.update(row).eq('id', section.id)
  return (await sendOne(request.select('id').single())).id
}

export async function saveTrade(client: LaffaClient, trade: New<Trade>): Promise<number> {
  const table = client.from('trades')
  const row = { ...toNameRow(trade), icon: trade.icon, is_active: trade.isActive }
  const request = trade.id === undefined ? table.insert({ ...row, position: trade.position }) : table.update(row).eq('id', trade.id)
  return (await sendOne(request.select('id').single())).id
}

/** Saves the order of a whole list. */
export async function reorder(client: LaffaClient, list: Enums['ordered_list'], ids: number[]): Promise<void> {
  await send(client.rpc('reorder', { p_list: list, p_ids: ids }))
}
