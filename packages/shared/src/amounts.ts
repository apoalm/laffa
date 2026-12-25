import { toLatinDigits } from './phone'

// What people type into a field for an amount, and back.

/** Digits, with an optional fraction of one or two. Commas only between thousands: "15,5" is not 155. */
const DECIMAL = /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/

function parseHundredths(text: string, max: number): number | null {
  const plain = toLatinDigits(text).trim().replace('٫', '.').replaceAll('٬', ',')
  if (!DECIMAL.test(plain)) return null
  const value = Math.round(Number(plain.replaceAll(',', '')) * 100)
  return value <= max ? value : null
}

// Amounts are 4-byte integers in the database.
const MAX_CENTS = 2_000_000_000

/** Reads pounds as piasters, or null if it is no amount. */
export const parsePrice = (text: string) => parseHundredths(text, MAX_CENTS)

/** An amount for a text field. To show one, use formatPrice. */
export const priceText = (cents: number) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2))

/** Reads a percentage from 0 to 100 as basis points: 10% is 1000. */
export const parsePercent = (text: string) => parseHundredths(text, 10_000)

/** Basis points as a percentage, without the sign. */
export const formatPercent = (bps: number) => String(bps / 100)

/** Reads a whole number, up to what a smallint holds. */
export function parseCount(text: string): number | null {
  const plain = toLatinDigits(text).trim()
  if (!/^\d+$/.test(plain)) return null
  const count = Number(plain)
  return count <= 32_767 ? count : null
}

const QUARTERS = ['', '¼', '½', '¾']

/** A weight in kilos, as it is written in the shop. Items are sold in quarters of a kilo. */
export function kilosText(grams: number): string {
  const whole = Math.floor(grams / 1000)
  const quarter = QUARTERS[Math.round((grams % 1000) / 250)] ?? ''
  return whole === 0 ? quarter : `${whole}${quarter}`
}
