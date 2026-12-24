import type { LoginSession } from '@laffa/ui/auth/login-flow'
import { create } from 'zustand'

type LoginState = LoginSession & {
  /** A code for a new password was right. Until it is chosen, the sign-in page asks for nothing else. */
  choosingPassword: boolean
}

const EMPTY: LoginState = { phone: null, codesSentAt: {}, choosingPassword: false }

/**
 * In memory only: a phone number must not reach the URL or the storage. The server never writes to it,
 * because all visitors share its memory.
 */
export const useLoginStore = create<LoginState>(() => EMPTY)

export const rememberCode = (phone: string, sentAt: number) =>
  useLoginStore.setState(({ codesSentAt }) => ({ codesSentAt: { ...codesSentAt, [phone]: sentAt } }))

export const resetLogin = () => useLoginStore.setState(EMPTY)
