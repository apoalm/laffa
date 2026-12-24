import { describe, expect, it } from 'vitest'

import config from '../../../supabase/config.jsonc?raw'
import { OTP_EXPIRY_SECONDS, OTP_RESEND_SECONDS } from './auth-config'
import { passwordSchema } from './schemas/auth'

// Every comment in the file is on a line of its own, so dropping those lines leaves plain JSON.
const { auth } = JSON.parse(config.replace(/^\s*\/\/.*$/gm, '')) as {
  auth: { minimum_password_length: number; sms: { otp_expiry: number; max_frequency: string } }
}

describe('the UI and the auth server agree', () => {
  it('on how long a code is valid', () => {
    expect(auth.sms.otp_expiry).toBe(OTP_EXPIRY_SECONDS)
  })

  it('on how soon a code can be sent again', () => {
    expect(auth.sms.max_frequency).toBe(`${OTP_RESEND_SECONDS}s`)
  })

  it('on the shortest password', () => {
    const length = auth.minimum_password_length

    expect(passwordSchema.safeParse('a'.repeat(length)).success).toBe(true)
    expect(passwordSchema.safeParse('a'.repeat(length - 1)).success).toBe(false)
  })
})
