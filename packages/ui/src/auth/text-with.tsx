import { formatPhone } from '@laffa/shared'
import type { ReactNode } from 'react'

/** Shows a translated text with a node in place of the value it was built with. */
export function TextWith({ text, value, children }: { text: string; value: string; children: ReactNode }) {
  const at = text.indexOf(value)
  if (at < 0) return text
  return (
    <>
      {text.slice(0, at)}
      {children}
      {text.slice(at + value.length)}
    </>
  )
}

/** A phone number reads left to right in both languages. */
export function PhoneText({ phone }: { phone: string }) {
  return <bdi dir="ltr">{formatPhone(phone)}</bdi>
}
