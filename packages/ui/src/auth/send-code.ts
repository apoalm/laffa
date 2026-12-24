import type { AuthActions } from '@laffa/api'
import { OTP_RESEND_SECONDS } from '@laffa/shared'

export type LoginSession = {
  phone: string | null
  /** When the last code was sent to this phone, in milliseconds. */
  codeSentAt: number | null
}

/**
 * Sends a code, unless this phone got one so recently that another would be refused.
 * Returns the session to keep.
 */
export async function ensureCode(
  actions: AuthActions,
  session: LoginSession,
  phone: string,
  options: { createUser: boolean },
): Promise<LoginSession> {
  const { codeSentAt } = session
  const recent =
    session.phone === phone && codeSentAt !== null && Date.now() - codeSentAt < OTP_RESEND_SECONDS * 1000
  if (recent) return session
  await actions.sendCode(phone, options)
  return { phone, codeSentAt: Date.now() }
}
