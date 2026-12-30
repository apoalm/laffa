import { expect, it } from 'vitest'

import { craftingSchema, tradeNamesSchema } from './crafting'

const answer = {
  state: 'ready', has_now_room: true, center: { id: 1, name_ar: 'القوصية', name_en: 'El Qusiya' },
  trades: [{ id: 3, name_ar: 'سباك', name_en: 'Plumber', icon: 'droplet' }],
  subscription: { status: 'trial', ends_at: '2027-02-25T22:00:00+00:00', renews: true, price_cents: null },
}

it('reads whether a craftsman receives requests, and why not', () => {
  expect(craftingSchema.parse(answer)).toEqual({
    state: 'ready', hasNowRoom: true, center: { id: 1, nameAr: 'القوصية', nameEn: 'El Qusiya' },
    trades: [{ id: 3, nameAr: 'سباك', nameEn: 'Plumber', icon: 'droplet' }],
    subscription: { status: 'trial', endsAt: '2027-02-25T22:00:00+00:00', renews: true, priceCents: null },
  })
  expect(craftingSchema.safeParse({ ...answer, state: 'busy' }).success).toBe(false)
})

it('reads the trades of a craftsman in a list', () => {
  expect(tradeNamesSchema.parse([{ name_ar: 'سباك', name_en: 'Plumber' }])).toEqual([{ nameAr: 'سباك', nameEn: 'Plumber' }])
})
