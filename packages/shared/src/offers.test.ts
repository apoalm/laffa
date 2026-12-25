import { describe, expect, it, test } from 'vitest'

import { bestOffer, discountedCents, offerRunsAt, type OfferRule } from './offers'

// The same cases as supabase/tests/24_offer_rules.test.sql: a preview must show what an order will cost.
describe('discountedCents', () => {
  const percent = (value: number) => ({ discount_type: 'percent', percent: value, amount_cents: null }) as const
  const amount = (value: number) => ({ discount_type: 'amount', percent: null, amount_cents: value }) as const
  test.each([
    [12000, percent(20), 9600],
    [4500, percent(15), 3825],
    [3333, percent(10), 3000],
    [1050, percent(25), 800],
    [1024, percent(1), 1024],
    [1000, percent(99), 25],
    [20, percent(50), 20],
    [14000, amount(1500), 12500],
    [1000, amount(2000), 25],
  ])('%i with %o is %i', (cents, offer, expected) => expect(discountedCents(cents, offer)).toBe(expected))
})

const at = (time: string) => Date.parse(`2026-12-${time}:00+02:00`)
const NOW = at('24T16:00')
const offer = (more: Partial<OfferRule> = {}): OfferRule => ({
  target: 'store', product_id: null, category_id: null, discount_type: 'percent', percent: 10, amount_cents: null,
  starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-31T22:00:00Z', weekdays: null, daily_from: null, daily_to: null,
  is_active: true, stopped_at: null, ...more,
})

describe('offerRunsAt', () => {
  const evening = { daily_from: '15:00:00', daily_to: '18:00:00' }
  const night = { daily_from: '22:00', daily_to: '02:00', weekdays: [4] }
  test.each([
    ['all the time', {}, NOW, true],
    ['before it starts', { starts_at: '2026-12-25T00:00:00Z' }, NOW, false],
    ['when it ends', { ends_at: '2026-12-24T14:00:00Z' }, NOW, false],
    ['while it is off', { is_active: false }, NOW, false],
    ['after Laffa stopped it', { stopped_at: '2026-12-20T00:00:00Z' }, NOW, false],
    ['within its hours', evening, NOW, true],
    ['when its hours end', evening, at('24T18:00'), false],
    ['on its day', { weekdays: [4] }, NOW, true],
    ['on another day', { weekdays: [5, 6] }, NOW, false],
    ['before midnight', night, at('24T23:00'), true],
    ['after midnight, still of the evening before', night, at('25T01:00'), true],
    ['after midnight of another evening', night, at('24T01:00'), false],
  ])('%s', (_, more, now, expected) => expect(offerRunsAt(offer(more), now)).toBe(expected))
})

describe('bestOffer', () => {
  const store = offer()
  const item = offer({ target: 'product', product_id: 'p', discount_type: 'amount', percent: null, amount_cents: 1500 })
  const product = (price_cents: number) => ({ id: 'p', category_id: 'c', price_cents })

  it('takes the one that lowers the price most, and never two', () => {
    expect(bestOffer(product(10000), [store, item], NOW)).toEqual({ offer: item, cents: 8500 })
    expect(bestOffer(product(20000), [store, item], NOW)).toEqual({ offer: store, cents: 18000 })
  })

  it('leaves out what does not concern the item now', () => {
    const others = [
      offer({ target: 'product', product_id: 'other' }), offer({ target: 'category', category_id: 'other' }),
      offer({ target: 'order' }), offer({ is_active: false }),
    ]
    expect(bestOffer(product(10000), others, NOW)).toBeNull()
    expect(bestOffer(product(10000), [offer({ target: 'category', category_id: 'c', percent: 20 })], NOW)?.cents).toBe(8000)
  })

  it('is nothing if the price stays the same', () => expect(bestOffer(product(20), [store], NOW)).toBeNull())
})
