import { describe, expect, it, test } from 'vitest'

import {
  addLine, addLines, type CartLine, cartCents, cartCount, cartSchema, lineCents, lineKey, MAX_LINES, quoteSchema, setAmount, setNote, setPrescription, toQuoteItems,
} from './cart'

const shop = { id: 's1', name: 'مشويات الحاج', nameEn: 'El Hag Grill', centerId: 7 }
const line = (more: Partial<CartLine> = {}): CartLine => {
  const { productId = 'kofta', optionIds = [] } = more
  return {
    key: lineKey(productId, optionIds), productId, optionIds, pieces: 1, name: 'كفتة', nameEn: null, optionNames: [], unitCents: 12000,
    beforeCents: null, ...more,
  }
}
let count = 0
const newId = () => `id-${(count += 1)}`
const add = (cart: Parameters<typeof addLine>[0], one: CartLine, store = shop) => {
  const next = addLine(cart, store, one, newId)
  if (typeof next === 'string' || !next) throw new Error(`not added: ${next}`)
  return next
}

describe('what a line costs', () => {
  // The same numbers as in supabase/tests/28_cart_prices.test.sql: the menu must show what an order will cost.
  test.each([
    ['a quarter of a kilo ends on a quarter of a pound', { unitCents: 3550, grams: 250 }, 900],
    ['three quarters of a kilo', { unitCents: 2000, grams: 750 }, 1500],
    ['a kilo and a quarter', { unitCents: 3333, grams: 1250 }, 4175],
    ['an option of an item by weight is per kilo', { unitCents: 11000, grams: 2000 }, 22000],
    ['two pieces with an offer and an extra', { unitCents: 11100, pieces: 2 }, 22200],
    ['something by weight is never free', { unitCents: 10, grams: 250 }, 25],
  ])('%s', (_, amount, cents) => expect(lineCents(amount)).toBe(cents))
})

describe('adding', () => {
  it('starts a cart with the store', () => {
    expect(addLine(null, shop, line(), () => 'first')).toEqual({
      storeId: 's1', storeName: 'مشويات الحاج', storeNameEn: 'El Hag Grill', centerId: 7, lines: [line()], note: '', prescriptionPath: null, requestId: 'first',
    })
  })

  it('adds to the line with the same choices, in whatever order they were made', () => {
    const first = add(null, line({ optionIds: ['a', 'b'] }))
    const second = add(first, line({ optionIds: ['b', 'a'], pieces: 2 }))
    expect(second.lines.map(({ pieces }) => pieces)).toEqual([3])
  })

  it('makes a line for other choices', () => {
    const cart = add(add(null, line({ optionIds: ['a'] })), line({ optionIds: ['a', 'b'] }))
    expect(cart.lines).toHaveLength(2)
  })

  it('shows the price of today on a line that was there', () => {
    const cart = add(add(null, line()), line({ unitCents: 9600, beforeCents: 12000 }))
    expect(cart.lines).toMatchObject([{ pieces: 2, unitCents: 9600, beforeCents: 12000 }])
  })

  it('takes the new amount if the item is sold in another way now', () => {
    const cart = add(add(null, line({ pieces: 3 })), line({ pieces: undefined, grams: 250 }))
    expect(cart.lines).toHaveLength(1)
    expect(toQuoteItems(cart)).toEqual([{ productId: 'kofta', optionIds: [], grams: 250 }])
  })

  it('leaves the cart of another store alone', () => {
    const cart = add(null, line())
    expect(addLine(cart, { id: 's2', name: 'تاني', nameEn: null, centerId: 7 }, line(), newId)).toBe('other_store')
  })

  it('has room for as many lines as the database takes', () => {
    let cart = add(null, line({ productId: 'p0' }))
    for (let index = 1; index < MAX_LINES; index += 1) cart = add(cart, line({ productId: `p${index}` }))
    expect(addLine(cart, shop, line({ productId: 'one-more' }), newId)).toBe('full')
    expect(add(cart, line({ productId: 'p7' })).lines).toHaveLength(50)
  })
})

describe('adding all of an old order', () => {
  it('starts a cart, or adds to the one of the same store', () => {
    const order = [line({ pieces: 2 }), line({ productId: 'cola' })]
    expect(addLines(null, shop, order, newId)).toMatchObject({ storeId: 's1', lines: [{ pieces: 2 }, { productId: 'cola' }] })
    expect(addLines(add(null, line()), shop, order, newId)).toMatchObject({ lines: [{ pieces: 3 }, { productId: 'cola' }] })
  })

  it('takes all of it or nothing', () => {
    const cart = add(null, line())
    expect(addLines(cart, { ...shop, id: 's2' }, [line()], newId)).toBe('other_store')
    const many = Array.from({ length: MAX_LINES }, (_, index) => line({ productId: `p${index}` }))
    expect(addLines(cart, shop, many, newId)).toBe('full')
  })
})

describe('changing', () => {
  it('changes an amount', () => {
    const cart = add(add(null, line()), line({ productId: 'rice', pieces: undefined, grams: 250 }))
    expect(setAmount(cart, lineKey('rice', []), 750, newId)?.lines).toMatchObject([{ pieces: 1 }, { grams: 750 }])
  })

  it('goes no further than 99 pieces and 50 kilos', () => {
    const cart = add(add(null, line()), line({ productId: 'rice', pieces: undefined, grams: 250 }))
    expect(setAmount(cart, 'kofta', 100, newId)?.lines[0]?.pieces).toBe(99)
    expect(setAmount(cart, 'rice', 50_250, newId)?.lines[1]?.grams).toBe(50_000)
    expect(add(add(null, line({ pieces: 98 })), line({ pieces: 5 })).lines[0]?.pieces).toBe(99)
  })

  it('removes a line at zero, and the cart with the last one', () => {
    const cart = add(add(null, line()), line({ productId: 'rice' }))
    const one = setAmount(cart, 'kofta', 0, newId)
    expect(one?.lines.map(({ productId }) => productId)).toEqual(['rice'])
    expect(setAmount(one, 'rice', 0, newId)).toBeNull()
  })

  it('is another order after every change, and the same one until then', () => {
    const cart = add(null, line())
    const id = cart.requestId
    cartCents(cart)
    toQuoteItems(cart)
    expect(cart.requestId).toBe(id)
    const ids = [id, add(cart, line()).requestId, setAmount(cart, 'kofta', 2, newId)?.requestId, setNote(cart, 'بسرعة', newId)?.requestId]
    expect(new Set(ids).size).toBe(4)
  })

  it('does nothing to a line that is gone, or without a cart', () => {
    const cart = add(null, line())
    expect(setAmount(cart, 'gone', 3, newId)).toBe(cart)
    expect(setAmount(null, 'kofta', 3, newId)).toBeNull()
    expect(setNote(null, 'x', newId)).toBeNull()
  })
})

it('counts pieces, and something by weight as one', () => {
  expect(cartCount(null)).toBe(0)
  expect(cartCount(add(add(null, line({ pieces: 2 })), line({ productId: 'tomato', pieces: undefined, grams: 750 })))).toBe(3)
})

describe('a cart that was kept', () => {
  const cart = add(add(null, line()), line({ productId: 'tomato', pieces: undefined, grams: 250 }))
  it('is read as it was written', () => expect(cartSchema.parse(JSON.parse(JSON.stringify(cart)))).toEqual(cart))

  it('has no prescription if an older version of the site wrote it', () => {
    expect(cartSchema.parse({ ...cart, prescriptionPath: undefined }).prescriptionPath).toBeNull()
  })
  it.each([
    ['no lines', { ...cart, lines: [] }],
    ['a line without an amount', { ...cart, lines: [line({ pieces: undefined })] }],
    ['a price that is none', { ...cart, lines: [line({ unitCents: Number.NaN })] }],
    ['something else', { cart: true }],
  ])('is refused with %s', (_, value) => expect(cartSchema.safeParse(JSON.parse(JSON.stringify(value))).success).toBe(false))
})

it('is another order with another photo of the prescription', () => {
  const cart = add(null, line())
  const next = setPrescription(cart, 'prescription/1.webp', newId)
  expect(next).toEqual({ ...cart, prescriptionPath: 'prescription/1.webp', requestId: expect.any(String) })
  expect(next?.requestId).not.toBe(cart.requestId)
  expect(setPrescription(null, 'prescription/1.webp', newId)).toBeNull()
})

it('sums the lines', () => {
  expect(cartCents(null)).toBe(0)
  expect(cartCents(add(add(null, line({ pieces: 2 })), line({ productId: 'tomato', unitCents: 3550, pieces: undefined, grams: 250 })))).toBe(24_900)
})

describe('an answer of quote_cart', () => {
  const answer = {
    state: 'open',
    lines: [
      {
        product_id: 'p', problem: null, needs_prescription: true, name: 'كفتة', name_en: 'Kofta', sale_unit: 'piece', pieces: 2, grams: null, offer_id: 'f',
        options: [{ id: 'o', group: 'إضافات', group_en: 'Extras', name: 'جبنة', name_en: 'Cheese', price_cents: 1500 }],
        unit_original_cents: 13500, unit_price_cents: 11100, original_cents: 27000, total_cents: 22200,
      },
      {
        product_id: null, problem: 'gone', needs_prescription: false, name: null, name_en: null, sale_unit: null, pieces: 1, grams: null, offer_id: null, options: [],
        unit_original_cents: null, unit_price_cents: null, original_cents: null, total_cents: null,
      },
    ],
    items_original_cents: 27000, items_discount_cents: 4800, order_offer_id: 'f2', offer_discount_cents: 2000, items_total_cents: 20200,
    delivery_fee_cents: 1500, total_cents: 21700, min_order_cents: 0, max_order_cents: 100000, is_below_min: false, is_over_max: false,
    next_offer: { missing_cents: 3400, min_order_cents: 20000, percent: null, amount_cents: 2000 },
  }

  it('is read as the app writes things', () => {
    expect(quoteSchema.parse(answer)).toEqual({
      state: 'open',
      lines: [
        {
          productId: 'p', problem: null, needsPrescription: true, name: 'كفتة', nameEn: 'Kofta', unit: 'piece', pieces: 2, grams: null, offerId: 'f',
          options: [{ id: 'o', group: 'إضافات', groupEn: 'Extras', name: 'جبنة', nameEn: 'Cheese', priceCents: 1500 }],
          unitOriginalCents: 13500, unitPriceCents: 11100, originalCents: 27000, totalCents: 22200,
        },
        {
          productId: null, problem: 'gone', needsPrescription: false, name: null, nameEn: null, unit: null, pieces: 1, grams: null, offerId: null, options: [],
          unitOriginalCents: null, unitPriceCents: null, originalCents: null, totalCents: null,
        },
      ],
      itemsOriginalCents: 27000, itemsDiscountCents: 4800, orderDiscountCents: 2000, itemsTotalCents: 20200, deliveryFeeCents: 1500,
      totalCents: 21700, minOrderCents: 0, maxOrderCents: 100000, isBelowMin: false, isOverMax: false,
      nextOffer: { missingCents: 3400, minOrderCents: 20000, percent: null, amountCents: 2000 },
    })
  })

  it.each(['total_cents', 'lines', 'state', 'next_offer'])('is refused without %s', (name) => {
    expect(quoteSchema.safeParse({ ...answer, [name]: undefined }).success).toBe(false)
  })
})
