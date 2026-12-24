import type { AuthActions } from '@laffa/api'
import { OTP_RESEND_SECONDS } from '@laffa/shared'

/** When the last code was sent to each number, in milliseconds. */
export type CodesSentAt = Readonly<Record<string, number>>

/** The codes on their way, by number. They outlive the screen that asked for them. */
const sending = new Map<string, Promise<void>>()

export type CodeSender = {
  /** Sends a code. While one is on its way to the same number, it waits for that one instead. */
  send(phone: string, options: { createUser: boolean }): Promise<void>
  /** Sends a code, unless this number got one so recently that another would be refused. */
  ensure(phone: string, options: { createUser: boolean }): Promise<void>
}

/** `onSent` is called for every code that was sent, also after the visitor left the screen. */
export function createCodeSender(
  actions: AuthActions,
  sentAt: (phone: string) => number | undefined,
  onSent: (phone: string, sentAt: number) => void,
): CodeSender {
  function send(phone: string, options: { createUser: boolean }) {
    const running = sending.get(phone)
    if (running) return running
    const next = actions
      .sendCode(phone, options)
      .then(() => onSent(phone, Date.now()))
      .finally(() => sending.delete(phone))
    sending.set(phone, next)
    return next
  }

  return {
    send,
    async ensure(phone, options) {
      const last = sentAt(phone)
      if (last !== undefined && Date.now() - last < OTP_RESEND_SECONDS * 1000) return
      await send(phone, options)
    },
  }
}
