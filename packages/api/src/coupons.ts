import { AppError, type couponSchema, type Database } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { bannerState } from './banners'
import { type LaffaClient, send, sendOne, supabaseCodeOf } from './client'

export type Coupon = Omit<Database['public']['Tables']['coupons']['Row'], 'created_at' | 'updated_at'>
/** With what became of it. Laffa pays for an order when it is delivered. */
export type AdminCoupon = Coupon & { uses: number; costCents: number; salesCents: number }

export const COUPONS_KEY = ['coupons']

const COLUMNS = `id, code, discount_type, percent, amount_cents, max_discount_cents, min_order_cents, starts_at, ends_at, max_uses,
  max_uses_per_customer, first_order_only, center_id, section_id, is_active` as const

/** Every coupon for an admin, the newest first. */
export function couponsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: COUPONS_KEY,
    async queryFn(): Promise<AdminCoupon[]> {
      const [coupons, stats] = await Promise.all([
        send(client.from('coupons').select(COLUMNS).order('created_at', { ascending: false }).order('id', { ascending: false })),
        send(client.rpc('coupon_stats')),
      ])
      const byId = new Map(stats.data?.map((one) => [one.coupon_id, one]))
      return (coupons.data ?? []).map((coupon) => {
        const used = byId.get(coupon.id)
        return { ...coupon, uses: used?.uses ?? 0, costCents: used?.cost_cents ?? 0, salesCents: used?.sales_cents ?? 0 }
      })
    },
  })
}

/** The coupons that a banner opens now. The database shows customers no others. */
export function bannerCouponsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...COUPONS_KEY, 'banners'],
    async queryFn(): Promise<Coupon[]> {
      const { data } = await send(client.from('coupons').select(COLUMNS))
      return data ?? []
    },
  })
}

/** Without an id the coupon is new. Returns the id. */
export async function saveCoupon(client: LaffaClient, { id, values }: { id?: number; values: ReturnType<typeof couponSchema.parse> }): Promise<number> {
  const table = client.from('coupons')
  const request = id === undefined ? table.insert(values) : table.update(values).eq('id', id)
  try {
    return (await sendOne(request.select('id').single())).id
  } catch (error) {
    if (error instanceof AppError && supabaseCodeOf(error.cause) === '23505') throw new AppError('coupon_code_taken', { cause: error })
    throw error
  }
}

/** Whether it can be used now, by its own dates. */
export const couponState = bannerState
