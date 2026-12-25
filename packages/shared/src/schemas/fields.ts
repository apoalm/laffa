import { z } from 'zod'

import { parseCount, parsePercent, parsePrice } from '../amounts'
import type { AppErrorCode } from '../errors'
import { toLatinDigits } from '../phone'

// Issue messages are error codes, so the UI translates a single vocabulary.
export const code = (value: AppErrorCode) => ({ error: value })

export const text = (min: number, max: number, error: AppErrorCode) =>
  z.string(code(error)).trim().min(min, code(error)).max(max, code(error))

export const id = (error: AppErrorCode) => z.number(code(error)).int(code(error))

/** A text field whose value becomes a number, or an error if it cannot be read or is below the minimum. */
const parsed = (parse: (value: string) => number | null, error: AppErrorCode, min: number) =>
  z.string(code(error)).transform((value, ctx) => {
    const number = parse(value)
    if (number !== null && number >= min) return number
    ctx.addIssue({ code: 'custom', message: error })
    return z.NEVER
  })

const emptyAsNull = z.string().trim().length(0).transform(() => null)

export const price = (min = 0) => parsed(parsePrice, 'price_invalid', min)
export const count = (min = 1) => parsed(parseCount, 'number_invalid', min)
export const percent = () => parsed(parsePercent, 'commission_invalid', 0)

/** Lets a field stay empty. The schema comes second, so its error is the one that shows. */
export const optional = <T extends z.ZodType>(schema: T) =>
  // Takes anything, and tells a form that it is text.
  z.custom<string>().transform((value, ctx): z.output<T> | null => {
    if (emptyAsNull.safeParse(value ?? '').success) return null
    const result = schema.safeParse(value)
    if (result.success) return result.data
    for (const issue of result.error.issues) ctx.addIssue({ code: 'custom', message: issue.message })
    return z.NEVER
  })

/** A mobile, a land line or a short number, as the database takes it. */
export const servicePhone = z
  .string(code('store_phone_invalid'))
  .transform((value) => toLatinDigits(value).replace(/[\s().-]/g, ''))
  .pipe(z.string().regex(/^\+?[0-9]{3,15}$/, code('store_phone_invalid')))
