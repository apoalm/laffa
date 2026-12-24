import { describe, expect, it } from 'vitest'

import * as shared from './index'

describe('package entry', () => {
  it('exports the whole public API', () => {
    expect(Object.keys(shared).sort()).toEqual([
      'APP_ERROR_CODES',
      'AppError',
      'LOGIN_STEPS',
      'OTP_EXPIRY_SECONDS',
      'OTP_RESEND_SECONDS',
      'createI18n',
      'directionOf',
      'formatNumber',
      'formatPhone',
      'formatPrice',
      'fullNameSchema',
      'getAccessDecision',
      'inviteCodeSchema',
      'isAppErrorCode',
      'newPasswordFormSchema',
      'normalizeEgyptPhone',
      'otpSchema',
      'passwordSchema',
      'phoneFormSchema',
      'phoneSchema',
      'publicImageUrl',
      'registrationFormSchema',
      'resolveLocale',
      'resolveLoginStep',
      'roleHome',
      'safeRedirect',
      'signInFormSchema',
      'toLatinDigits',
    ])
  })
})
