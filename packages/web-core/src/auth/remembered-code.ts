import { OTP_EXPIRY_SECONDS } from '@laffa/shared'
import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'

import type { LoginSearch } from './login-page'
import { rememberCode, useLoginStore } from './login-store'

// A phone may drop the page while its owner reads the message with the code. The number is then kept in
// this tab only, as long as the code works and its screen is open. It never reaches the URL or other tabs.

const KEY = 'laffa-code'
const codeSchema = z.object({ phone: z.string(), step: z.enum(['code', 'forgot']), sentAt: z.number() })
type RememberedCode = z.infer<typeof codeSchema>

/** Storage can be blocked, and the sign-in works without it. */
function attemptStorage<T>(use: () => T): T | undefined {
  try {
    return use()
  } catch {
    return undefined
  }
}

const save = (code: RememberedCode) => attemptStorage(() => sessionStorage.setItem(KEY, JSON.stringify(code)))
const forget = () => attemptStorage(() => sessionStorage.removeItem(KEY))

function read(): RememberedCode | undefined {
  const code = attemptStorage(() => codeSchema.parse(JSON.parse(sessionStorage.getItem(KEY) ?? 'null')))
  const age = Date.now() - (code?.sentAt ?? 0)
  return age >= 0 && age < OTP_EXPIRY_SECONDS * 1000 ? code : undefined
}

/** Brings a visitor back to the screen of their code after the page was loaded again. */
export function useRememberedCode({ step, redirect }: LoginSearch, isSignedIn: boolean) {
  const router = useRouter()
  const { phone, codesSentAt } = useLoginStore()
  const sentAt = phone ? codesSentAt[phone] : undefined

  // Only what the page was opened with counts, so this runs once, before the effect below. The server does not know the number, so it has already
  // sent the visitor to the phone step.
  useEffect(() => {
    const code = read()
    if (!code || isSignedIn || phone || step !== 'phone') return
    rememberCode(code.phone, code.sentAt)
    useLoginStore.setState({ phone: code.phone })
    void router.navigate({ to: '/login', search: { redirect, step: code.step }, replace: true, state: { loginTrail: [] } })
  }, [])

  useEffect(() => {
    if (phone && sentAt && (step === 'code' || step === 'forgot')) save({ phone, step, sentAt })
    else forget()
  }, [phone, sentAt, step])

  useEffect(() => () => void forget(), [])
}
