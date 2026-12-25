import type { bannerSchema, Database } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne } from './client'

export type Banner = Omit<Database['public']['Tables']['banners']['Row'], 'created_at' | 'updated_at'>
type BannerValues = ReturnType<typeof bannerSchema.parse>

export const BANNERS_KEY = ['banners']

/** Every banner for an admin. Everybody else gets those that run now. */
export function bannersQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: BANNERS_KEY,
    async queryFn(): Promise<Banner[]> {
      const { data } = await send(
        client
          .from('banners')
          .select(
            `id, title_ar, title_en, subtitle_ar, subtitle_en, badge_ar, badge_en, button_ar, button_en, color, icon, image_path,
             target, store_id, section_id, coupon_id, center_id, starts_at, ends_at, is_active, position`,
          )
          .order('position')
          .order('id'),
      )
      return data ?? []
    },
  })
}

export type BannerStore = { id: string; name: string; centerId: number }

/** The stores a banner can open: those whose merchant may work. */
export function bannerStoresQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: ['banner-stores'],
    async queryFn(): Promise<BannerStore[]> {
      const { data } = await send(
        client
          .from('stores')
          .select('id, name, center_id, merchant:profiles!inner(status)')
          .eq('merchant.status', 'active')
          .order('name'),
      )
      return (data ?? []).map((store) => ({ id: store.id, name: store.name, centerId: store.center_id }))
    },
  })
}

/** Without an id the banner is new, and gets the position. Returns the id. */
export async function saveBanner(
  client: LaffaClient,
  { id, values, position }: { id?: number; values: BannerValues; position: number },
): Promise<number> {
  const table = client.from('banners')
  const request = id === undefined ? table.insert({ ...values, position }) : table.update(values).eq('id', id)
  return (await sendOne(request.select('id').single())).id
}

export async function deleteBanner(client: LaffaClient, id: number): Promise<void> {
  await sendOne(client.from('banners').delete().eq('id', id).select('id').single())
}

export type BannerState = 'running' | 'scheduled' | 'ended' | 'off'

export function bannerState(banner: Pick<Banner, 'is_active' | 'starts_at' | 'ends_at'>, now: number): BannerState {
  if (banner.ends_at && Date.parse(banner.ends_at) <= now) return 'ended'
  if (!banner.is_active) return 'off'
  return Date.parse(banner.starts_at) > now ? 'scheduled' : 'running'
}
