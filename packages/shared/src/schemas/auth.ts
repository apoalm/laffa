import { z } from 'zod'

import type { AppErrorCode } from '../errors'
import { normalizeEgyptPhone, toLatinDigits } from '../phone'

// Issue messages are error codes, so the UI translates a single vocabulary.
const code = (value: AppErrorCode) => ({ error: value })

export const phoneSchema = z.string(code('invalid_phone')).transform((value, ctx) => {
  const phone = normalizeEgyptPhone(value)
  if (phone) return phone
  ctx.addIssue({ code: 'custom', message: 'invalid_phone' satisfies AppErrorCode })
  return z.NEVER
})

export const passwordSchema = z.string(code('weak_password')).min(8, code('weak_password'))

export const otpSchema = z
  .string(code('code_invalid'))
  .transform(toLatinDigits)
  .pipe(z.string().regex(/^\d{6}$/, code('code_invalid')))

export const fullNameSchema = z
  .string(code('name_invalid'))
  .trim()
  .min(2, code('name_invalid'))
  .max(80, code('name_invalid'))

export const inviteCodeSchema = z
  .string(code('invite_code_not_found'))
  .transform(toLatinDigits)
  .pipe(z.string().trim().toUpperCase())
  .transform((value) => value || undefined)
  .optional()
