// @vitest-environment jsdom
import { createI18n } from '@laffa/shared'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import { LanguageRow } from './language-row'

const mocks = vi.hoisted(() => ({ locale: 'ar', pending: false, changeLocale: vi.fn() }))
vi.mock('../locale/use-locale', () => ({ useLocale: () => mocks.locale }))
vi.mock('../locale/use-change-locale', () => ({ useChangeLocale: () => ({ changeLocale: mocks.changeLocale, pending: mocks.pending }) }))
afterEach(() => {
  cleanup()
  mocks.changeLocale.mockReset()
  mocks.pending = false
})
const show = (locale: 'ar' | 'en', hint?: string) => {
  mocks.locale = locale
  render(<I18nextProvider i18n={createI18n(locale, { ar: {}, en: {} })}><LanguageRow hint={hint} /></I18nextProvider>)
}

it.each([['ar', 'اللغةالعربي', 'en'], ['en', 'LanguageEnglish', 'ar']] as const)('says the language, and a press changes to the other one: %s', (locale, text, next) => {
  show(locale)
  expect(screen.getByRole('button').textContent).toBe(text)
  fireEvent.click(screen.getByRole('button'))
  expect(mocks.changeLocale).toHaveBeenCalledExactlyOnceWith(next)
})

it('takes no second press while the first one is saved', () => {
  mocks.pending = true
  show('en')
  expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true')
  fireEvent.click(screen.getByRole('button'))
  expect(mocks.changeLocale).not.toHaveBeenCalled()
})

it('can say whom it concerns', () => {
  show('en', 'Only for your own dashboard.')
  expect(screen.getByText('Only for your own dashboard.')).toBeTruthy()
})
