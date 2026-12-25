import type { Database, OfferRule, OfferValues } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne } from './client'
import { CHOICE, type Choice, toChoice } from './names'
import { sendAll } from './pages'

type OfferRow = Database['public']['Tables']['offers']['Row']
/** As the database has it, so the rules in @laffa/shared read it directly. */
export type Offer = OfferRule & Pick<OfferRow, 'id' | 'min_order_cents'>

export const OFFERS_KEY = ['offers']
export const ADMIN_OFFERS_KEY = ['admin-offers']

const COLUMNS = `id, target, product_id, category_id, discount_type, percent, amount_cents, min_order_cents,
  starts_at, ends_at, weekdays, daily_from, daily_to, is_active, stopped_at` as const

/** Every offer of a store for its merchant, the newest first. */
export function offersQuery(client: LaffaClient, storeId: string) {
  return queryOptions({
    queryKey: OFFERS_KEY,
    queryFn: (): Promise<Offer[]> =>
      sendAll((from, to) =>
        client.from('offers').select(COLUMNS).eq('store_id', storeId).order('created_at', { ascending: false }).order('id').range(from, to),
      ),
  })
}

export type AdminOffer = Offer & {
  storeName: string
  center: Choice | null
  /** Of the item or the category. */
  targetName: string | null
}

/** The offers of every store, for an admin. */
export function adminOffersQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: ADMIN_OFFERS_KEY,
    async queryFn(): Promise<AdminOffer[]> {
      const rows = await sendAll((from, to) =>
        client
          .from('offers')
          .select(
            `${COLUMNS}, store:stores(name, center:centers(${CHOICE})), product:products!offers_product_id_store_id_fkey(name),
             category:store_categories!offers_category_id_store_id_fkey(name)`,
          )
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to),
      )
      return rows.map(({ store, product, category, ...offer }) => ({
        ...offer,
        storeName: store.name,
        center: toChoice(store.center),
        targetName: product?.name ?? category?.name ?? null,
      }))
    },
  })
}

export type OfferState = 'running' | 'scheduled' | 'ended' | 'off' | 'stopped'

/** Where an offer stands. A running one may still wait for its days or hours. */
export function offerState(offer: Pick<Offer, 'is_active' | 'stopped_at' | 'starts_at' | 'ends_at'>, now: number): OfferState {
  if (offer.stopped_at) return 'stopped'
  if (Date.parse(offer.ends_at) <= now) return 'ended'
  if (!offer.is_active) return 'off'
  return Date.parse(offer.starts_at) > now ? 'scheduled' : 'running'
}

/** Without an id the offer is new. Returns the id. */
export async function saveOffer(
  client: LaffaClient,
  { id, storeId, values }: { id?: string; storeId: string; values: OfferValues },
): Promise<string> {
  const table = client.from('offers')
  const request = id === undefined ? table.insert({ ...values, store_id: storeId }) : table.update(values).eq('id', id)
  return (await sendOne(request.select('id').single())).id
}

export async function deleteOffer(client: LaffaClient, id: string): Promise<void> {
  await sendOne(client.from('offers').delete().eq('id', id).select('id').single())
}

/** An admin stops an offer, or brings it back. */
export async function stopOffer(client: LaffaClient, id: string, isStopped: boolean): Promise<void> {
  await send(client.rpc('stop_offer', { p_offer_id: id, p_stopped: isStopped }))
}
