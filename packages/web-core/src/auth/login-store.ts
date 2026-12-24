import type { LoginSession } from '@laffa/ui/auth/login-flow'
import { create } from 'zustand'

type LoginState = LoginSession & {
  /** A code for a new password was right. Until it is chosen, the sign-in page asks for nothing else. */
  choosingPassword: boolean
  /** Another user signed in elsewhere, so this page has no form to show until their account loads. */
  takenOver: boolean
  /** That account is on its way. */
  loadingAccount: boolean
  /** Changes when the form starts over, so that nothing of the last visitor stays in it. */
  form: number
}

const EMPTY: LoginState = {
  phone: null,
  codesSentAt: {},
  choosingPassword: false,
  takenOver: false,
  loadingAccount: false,
  form: 0,
}

/**
 * In memory only, so a phone number never reaches the URL. `remembered-code.ts` is the one exception to
 * keeping it out of the storage. The server never writes here, because all visitors share its memory.
 */
export const useLoginStore = create<LoginState>(() => EMPTY)

export const rememberCode = (phone: string, sentAt: number) =>
  useLoginStore.setState(({ codesSentAt }) => ({ codesSentAt: { ...codesSentAt, [phone]: sentAt } }))

export const resetLogin = () => useLoginStore.setState(({ form }) => ({ ...EMPTY, form: form + 1 }))
