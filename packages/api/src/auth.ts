import { AppError, type Locale, OTP_EXPIRY_SECONDS, type SignUpRole } from '@laffa/shared'

import { type LaffaClient, send, supabaseCodeOf } from './client'

export interface AuthActions {
  /**
   * Call this from the user's device, never from a server function: the database limits calls per
   * IP, and a server would share one IP among all visitors.
   */
  checkPhone(phone: string): Promise<'new' | 'registered'>
  sendCode(phone: string, opts: { createUser: boolean }): Promise<void>
  /** `sentAt` is when the code was sent, in milliseconds on the same clock as `now`. */
  verifyCode(input: { phone: string; code: string; sentAt: number }): Promise<void>
  signIn(input: { phone: string; password: string }): Promise<void>
  /**
   * `userId` is the user the form was opened for, here and below. If somebody else is signed in by
   * now, or nobody is, nothing is sent and it rejects with not_authenticated.
   */
  setPassword(input: { userId: string | null; password: string }): Promise<void>
  /** Also succeeds if the account is already registered, so reload the profile afterwards. */
  completeRegistration(input: {
    userId: string | null
    fullName: string
    role: SignUpRole
    locale: Locale
    inviteCode?: string
  }): Promise<void>
  /**
   * Signs out this device only. The device is signed out even when this rejects, so refresh the
   * session state either way.
   */
  signOut(): Promise<void>
}

/** True if the request failed because Supabase or the database answered with this code. */
const failedWith = (error: unknown, code: string): error is AppError =>
  error instanceof AppError && supabaseCodeOf(error.cause) === code

export function createAuthActions(client: LaffaClient, now: () => number = Date.now): AuthActions {
  /**
   * All tabs share one session, and another tab can replace it at any moment. Without this check, a form
   * would save one person's name and password to the account of the next.
   *
   * It only asks who is signed in on this device, so it reads the stored session, without a request
   * unless the token is about to expire. It decides nothing about access: the server checks the token
   * itself, and server code must use getClaims() or getUser().
   */
  async function requireUser(userId: string | null) {
    const { data } = await send(client.auth.getSession())
    if (!userId || data.session?.user.id !== userId) throw new AppError('not_authenticated')
  }

  return {
    async checkPhone(phone) {
      // phone_status returns nothing and answers with the HTTP status.
      const { status } = await send(client.rpc('phone_status', { p_phone: phone }))
      if (status === 200) return 'registered'
      if (status === 202) return 'new'
      throw new AppError('unknown')
    },

    async sendCode(phone, { createUser }) {
      await send(
        client.auth.signInWithOtp({
          phone,
          options: { channel: 'sms', shouldCreateUser: createUser },
        }),
      )
    },

    async verifyCode({ phone, code, sentAt }) {
      try {
        await send(client.auth.verifyOtp({ phone, token: code, type: 'sms' }))
      } catch (error) {
        // Supabase answers otp_expired for a wrong code too, so the age of the code tells them apart.
        if (!failedWith(error, 'otp_expired')) throw error
        const expired = now() - sentAt >= OTP_EXPIRY_SECONDS * 1000
        throw new AppError(expired ? 'code_expired' : 'code_invalid', {
          cause: error.cause,
        })
      }
    },

    async signIn({ phone, password }) {
      await send(client.auth.signInWithPassword({ phone, password }))
    },

    async setPassword({ userId, password }) {
      await requireUser(userId)
      try {
        await send(client.auth.updateUser({ password }))
      } catch (error) {
        // A retry after a later step failed sends the password that is already saved.
        if (!failedWith(error, 'same_password')) throw error
      }
    },

    async completeRegistration({ userId, fullName, role, locale, inviteCode }) {
      await requireUser(userId)
      try {
        await send(
          client.rpc('complete_registration', {
            p_full_name: fullName,
            p_role: role,
            p_locale: locale,
            ...(inviteCode ? { p_invite_code: inviteCode } : {}),
          }),
        )
      } catch (error) {
        // The answer to an earlier call may have been lost.
        if (!(error instanceof AppError && error.code === 'already_registered')) throw error
      }
    },

    async signOut() {
      await send(client.auth.signOut({ scope: 'local' }))
    },
  }
}
