import { z } from 'zod'

const cents = z.number().int()

/** The answer of my_driving: whether a driver receives orders now, and the numbers that decide it. */
export const drivingSchema = z
  .object({
    /** ready: orders show up. off: they said so. full: as many as the center allows. low_balance: the wallet lacks the fee. */
    state: z.enum(['ready', 'off', 'full', 'low_balance']),
    open_orders: z.number().int(),
    max_open_orders: z.number().int(),
    fee_cents: cents,
    free_until: z.string().nullable(),
    center: z.object({ id: z.number(), name_ar: z.string(), name_en: z.string() }),
  })
  .transform((driving) => ({
    state: driving.state,
    openOrders: driving.open_orders,
    maxOpenOrders: driving.max_open_orders,
    /** What Laffa takes for each order after the free period. */
    feeCents: driving.fee_cents,
    freeUntil: driving.free_until,
    center: { id: driving.center.id, nameAr: driving.center.name_ar, nameEn: driving.center.name_en },
  }))

export type Driving = z.output<typeof drivingSchema>
