import { z } from 'zod'

/** The answer of my_crafting: whether a craftsman receives requests now, and what decides it. */
export const craftingSchema = z
  .object({
    /** ready: requests show up. off: they said so. expired: the subscription stopped. */
    state: z.enum(['ready', 'off', 'expired']),
    has_now_room: z.boolean(),
    center: z.object({ id: z.number(), name_ar: z.string(), name_en: z.string() }),
    trades: z.array(z.object({ id: z.number(), name_ar: z.string(), name_en: z.string(), icon: z.string() })),
    subscription: z.object({
      status: z.enum(['trial', 'active', 'expired']),
      ends_at: z.string(),
      renews: z.boolean(),
      price_cents: z.number().int().nullable(),
    }),
  })
  .transform(({ state, has_now_room, center, trades, subscription }) => ({
    state,
    /** False while they have a request for now: only scheduled ones show up. */
    hasNowRoom: has_now_room,
    center: { id: center.id, nameAr: center.name_ar, nameEn: center.name_en },
    trades: trades.map(({ id, name_ar, name_en, icon }) => ({ id, nameAr: name_ar, nameEn: name_en, icon })),
    subscription: {
      status: subscription.status,
      /** The first moment after the last day. */
      endsAt: subscription.ends_at,
      renews: subscription.renews,
      /** What a month costs. Null until admins decide, and until then nobody stops. */
      priceCents: subscription.price_cents,
    },
  }))

export type Crafting = z.output<typeof craftingSchema>

/** The trades of a craftsman in list_subscriptions, in the order of the admin. */
export const tradeNamesSchema = z.array(z.object({ name_ar: z.string(), name_en: z.string() }).transform(({ name_ar, name_en }) => ({ nameAr: name_ar, nameEn: name_en })))
