// Arabic-Indic (U+0660-0669) and Extended Arabic-Indic (U+06F0-06F9) digits.
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g

export function toLatinDigits(input: string): string {
  // Both blocks start on a multiple of 16, so the low four bits are the digit.
  return input.replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) & 0xf))
}

// Spaces, separators and the invisible direction marks that come with pasted numbers.
const PHONE_NOISE = /[\s().\-\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g

/** A number with Latin digits, and without anything that is only there to be read. */
export const plainPhone = (input: string) => toLatinDigits(input).replace(PHONE_NOISE, '')

/** Returns the E.164 form of an Egyptian mobile number, or null if it is not one. */
export function normalizeEgyptPhone(input: string): string | null {
  const national = plainPhone(input)
    // The country code may come without a plus, as Supabase returns it.
    .replace(/^(\+20|0020|20(?=\d{10}$))/, '')
    .replace(/^0/, '')
  return /^1[0125]\d{8}$/.test(national) ? `+20${national}` : null
}

export function formatPhone(e164: string): string {
  return e164.replace(/^\+20(\d{2})(\d{4})(\d{4})$/, '+20 $1 $2 $3')
}
