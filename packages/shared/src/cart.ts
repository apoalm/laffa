import { z } from 'zod'

import { COUPON_PROBLEMS } from './coupons'

// The cart on the device. Its prices are only for the screen: quote_cart and place_order work out their own.

/** What the database takes in one order. */
export const MAX_LINES = 50
export const MAX_PIECES = 99
export const MAX_GRAMS = 50_000
/** Items by weight are sold in quarters of a kilo. */
export const GRAMS_STEP = 250

export type CartLine = {
  /** The item with its choices. */
  key: string
  productId: string
  optionIds: string[]
  /** One of the two, as the item is sold. */
  pieces?: number
  grams?: number
  name: string
  nameEn: string | null
  optionNames: { name: string; nameEn: string | null }[]
  /** For one piece or one kilo, with its offer and its extras. */
  unitCents: number
  /** The same without the offer. Null if there is none. */
  beforeCents: number | null
}

export type Cart = {
  storeId: string
  storeName: string
  storeNameEn: string | null
  /** The town of the store. Nobody can order from it to another one. */
  centerId: number
  lines: CartLine[]
  note: string
  /** The photo for the items that need a prescription, once it is uploaded. It is deleted after a week without an order. */
  prescriptionPath: string | null
  /** Names this order for the database, which takes it once. A cart that changed is another order. */
  requestId: string
} | null

export type QuoteItem = { productId: string; optionIds: string[]; pieces?: number; grams?: number }

/** The order in which somebody made the choices does not matter. */
export const lineKey = (productId: string, optionIds: readonly string[]) => [productId, ...optionIds.toSorted()].join(' ')

type Amount = Pick<CartLine, 'pieces' | 'grams'>

function withAmount<T extends Amount>(line: T, amount: number): T {
  return line.grams === undefined
    ? { ...line, pieces: Math.min(amount, MAX_PIECES) }
    : { ...line, grams: Math.min(amount, MAX_GRAMS) }
}

export const amountOf = (line: Amount) => line.grams ?? line.pieces ?? 0

/** What the cart keeps of a store. */
export type CartStore = { id: string; name: string; nameEn: string | null; centerId: number }
const storeOf = (store: CartStore) => ({ storeId: store.id, storeName: store.name, storeNameEn: store.nameEn, centerId: store.centerId })

/**
 * Adds a line, or its amount to the one with the same choices. "other_store" if the cart is from another
 * store, and "full" if there is no room for one more line: the cart stays as it is.
 */
export function addLine(
  cart: Cart,
  store: CartStore,
  line: CartLine,
  newId: () => string,
): NonNullable<Cart> | 'other_store' | 'full' {
  if (!cart) return { ...storeOf(store), lines: [withAmount(line, amountOf(line))], note: '', prescriptionPath: null, requestId: newId() }
  if (cart.storeId !== store.id) return 'other_store'
  const old = cart.lines.find(({ key }) => key === line.key)
  if (!old && cart.lines.length >= MAX_LINES) return 'full'
  // The store may sell it by weight now, and pieces and grams do not add up.
  const before = old && (old.grams === undefined) === (line.grams === undefined) ? amountOf(old) : 0
  const next = withAmount(line, before + amountOf(line))
  const lines = old ? cart.lines.map((one) => (one === old ? next : one)) : [...cart.lines, next]
  return { ...cart, ...storeOf(store), lines, requestId: newId() }
}

/** Adds all of them, or says why not and adds nothing. */
export function addLines(cart: Cart, store: CartStore, lines: readonly CartLine[], newId: () => string): Cart | 'other_store' | 'full' {
  let next = cart
  for (const line of lines) {
    const added = addLine(next, store, line, newId)
    if (typeof added === 'string') return added
    next = added
  }
  return next
}

/** Zero removes the line, and a cart without lines is none. */
export function setAmount(cart: Cart, key: string, amount: number, newId: () => string): Cart {
  if (!cart?.lines.some((line) => line.key === key)) return cart
  const lines = cart.lines.flatMap((line) => (line.key !== key ? [line] : amount > 0 ? [withAmount(line, amount)] : []))
  return lines.length > 0 ? { ...cart, lines, requestId: newId() } : null
}

export const setNote = (cart: Cart, note: string, newId: () => string): Cart => cart && { ...cart, note, requestId: newId() }

export const setPrescription = (cart: Cart, prescriptionPath: string | null, newId: () => string): Cart =>
  cart && { ...cart, prescriptionPath, requestId: newId() }

/** What a line costs. private.line_cents in the database does the same, and both have the same tests. */
export function lineCents({ unitCents, pieces = 0, grams }: Pick<CartLine, 'unitCents'> & Amount): number {
  if (grams === undefined) return unitCents * pieces
  // Customers pay cash, so a weight ends on a quarter of a pound.
  return Math.max(Math.round((unitCents * grams) / 25_000) * 25, 25)
}

/** How many things are in it. Something by weight is one. */
export const cartCount = (cart: Cart) => cart?.lines.reduce((sum, line) => sum + (line.pieces ?? 1), 0) ?? 0

export const cartCents = (cart: Cart) => cart?.lines.reduce((sum, line) => sum + lineCents(line), 0) ?? 0

export const toQuoteItems = (cart: Cart): QuoteItem[] =>
  cart?.lines.map(({ productId, optionIds, pieces, grams }) =>
    grams === undefined ? { productId, optionIds, pieces: pieces ?? 0 } : { productId, optionIds, grams },
  ) ?? []

// What the device kept

const savedLine = z.object({
  key: z.string(),
  productId: z.string(),
  optionIds: z.array(z.string()),
  pieces: z.number().int().positive().optional(),
  grams: z.number().int().positive().optional(),
  name: z.string(),
  nameEn: z.string().nullable(),
  optionNames: z.array(z.object({ name: z.string(), nameEn: z.string().nullable() })),
  unitCents: z.number().int(),
  beforeCents: z.number().int().nullable(),
})

/** An older version of the site may have written it, or the visitor. */
export const cartSchema = z.object({
  storeId: z.string(),
  storeName: z.string(),
  storeNameEn: z.string().nullable(),
  centerId: z.number().int(),
  lines: z.array(savedLine.refine((line) => (line.pieces === undefined) !== (line.grams === undefined))).min(1),
  note: z.string(),
  // Older versions of the site had none.
  prescriptionPath: z.string().nullable().default(null),
  requestId: z.string(),
})

// The answer of quote_cart

const cents = z.number().int()

const quoteLine = z
  .object({
    product_id: z.string().nullable(),
    problem: z.enum(['gone', 'sold_out', 'quantity', 'options']).nullable(),
    needs_prescription: z.boolean(),
    name: z.string().nullable(),
    name_en: z.string().nullable(),
    sale_unit: z.enum(['piece', 'kg']).nullable(),
    pieces: z.number().nullable(),
    grams: z.number().nullable(),
    options: z.array(
      z
        .object({
          id: z.string(), group: z.string(), group_en: z.string().nullable(), name: z.string(), name_en: z.string().nullable(), price_cents: cents,
        })
        .transform((option) => ({
          id: option.id, group: option.group, groupEn: option.group_en, name: option.name, nameEn: option.name_en, priceCents: option.price_cents,
        })),
    ),
    offer_id: z.string().nullable(),
    unit_original_cents: cents.nullable(),
    unit_price_cents: cents.nullable(),
    original_cents: cents.nullable(),
    total_cents: cents.nullable(),
  })
  .transform((line) => ({
    productId: line.product_id,
    /** Why it cannot be ordered. It is in no sum then. */
    problem: line.problem,
    /** It is not ordered without a photo of the prescription. */
    needsPrescription: line.needs_prescription,
    name: line.name,
    nameEn: line.name_en,
    unit: line.sale_unit,
    pieces: line.pieces,
    grams: line.grams,
    options: line.options,
    offerId: line.offer_id,
    unitOriginalCents: line.unit_original_cents,
    unitPriceCents: line.unit_price_cents,
    originalCents: line.original_cents,
    totalCents: line.total_cents,
  }))

const quoteAnswer = z.object({
  state: z.enum(['open', 'closed', 'paused']),
  lines: z.array(quoteLine),
  items_original_cents: cents,
  items_discount_cents: cents,
  offer_discount_cents: cents,
  items_total_cents: cents,
  delivery_fee_cents: cents.nullable(),
  total_cents: cents,
  min_order_cents: cents,
  max_order_cents: cents,
  is_below_min: z.boolean(),
  is_over_max: z.boolean(),
  next_offer: z
    .object({ missing_cents: cents, min_order_cents: cents, percent: z.number().nullable(), amount_cents: cents.nullable() })
    .transform((offer) => ({
      missingCents: offer.missing_cents,
      minOrderCents: offer.min_order_cents,
      percent: offer.percent,
      amountCents: offer.amount_cents,
    }))
    .nullable(),
})

const toQuote = (quote: z.output<typeof quoteAnswer>) => ({
  state: quote.state,
  lines: quote.lines,
  itemsOriginalCents: quote.items_original_cents,
  itemsDiscountCents: quote.items_discount_cents,
  orderDiscountCents: quote.offer_discount_cents,
  /** What the store gets. */
  itemsTotalCents: quote.items_total_cents,
  /** Null until an area is chosen. */
  deliveryFeeCents: quote.delivery_fee_cents,
  /** Before what Laffa takes off. */
  totalCents: quote.total_cents,
  minOrderCents: quote.min_order_cents,
  maxOrderCents: quote.max_order_cents,
  isBelowMin: quote.is_below_min,
  isOverMax: quote.is_over_max,
  nextOffer: quote.next_offer,
})

/** Reads what quote_cart answers. A number that is missing must never reach the screen as a price. */
export const quoteSchema = quoteAnswer.transform(toQuote)
export type Quote = z.output<typeof quoteSchema>

/** Reads what quote_order answers: the same for a customer, with what Laffa takes off. */
export const orderQuoteSchema = quoteAnswer
  .extend({
    coupon: z
      .object({
        code: z.string(), problem: z.enum(COUPON_PROBLEMS).nullable(), discount_cents: cents, min_order_cents: cents, missing_cents: cents,
      })
      .transform((coupon) => ({
        code: coupon.code,
        /** Why it takes nothing off. */
        problem: coupon.problem,
        discountCents: coupon.discount_cents,
        minOrderCents: coupon.min_order_cents,
        missingCents: coupon.missing_cents,
      }))
      .nullable(),
    wallet_balance_cents: cents,
    wallet_cents: cents,
    cash_due_cents: cents,
  })
  .transform((quote) => ({
    ...toQuote(quote),
    coupon: quote.coupon,
    walletBalanceCents: quote.wallet_balance_cents,
    /** What the wallet pays of this order. */
    walletCents: quote.wallet_cents,
    /** What is left for the courier to collect. */
    cashDueCents: quote.cash_due_cents,
  }))

export type OrderQuote = z.output<typeof orderQuoteSchema>
