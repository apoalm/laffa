// @vitest-environment jsdom
import type { Locale, SessionProfile } from '@laffa/shared'
import { Toaster } from '@laffa/ui/components/toaster'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAppI18n } from '../../lib/i18n'
import { CustomerCard } from './customer-card'

const profile: SessionProfile = {
  id: 'user-1',
  role: 'customer',
  status: 'active',
  fullName: 'سارة محمد',
  phone: '+201012345678',
  locale: 'ar',
  inviteCode: 'SARA2345',
}

function show(locale: Locale) {
  // user-event puts a clipboard on the page.
  const user = userEvent.setup()
  render(
    <I18nextProvider i18n={createAppI18n(locale)}>
      <CustomerCard profile={profile} />
      <Toaster dir="rtl" containerAriaLabel="toasts" />
    </I18nextProvider>,
  )
  return user
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('CustomerCard', () => {
  it('isolates the name and keeps the phone left to right', () => {
    show('en')
    expect(screen.getByText('سارة محمد').tagName).toBe('BDI')
    expect(screen.getByText('+20 10 1234 5678').getAttribute('dir')).toBe('ltr')
    expect(screen.getByText('SARA2345')).toBeTruthy()
  })

  it('copies the invite code and says so', async () => {
    const user = show('ar')
    await user.click(screen.getByRole('button', { name: 'انسخ كود الدعوة' }))
    expect(await screen.findByText('الكود اتنسخ.')).toBeTruthy()
    expect(await navigator.clipboard.readText()).toBe('SARA2345')
  })

  it('says when the browser refuses to copy', async () => {
    const user = show('en')
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    await user.click(screen.getByRole('button', { name: 'Copy invite code' }))
    expect(await screen.findByText('We couldn’t copy the code. Copy it by hand.')).toBeTruthy()
  })
})
