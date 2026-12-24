import type { Locale } from '@laffa/shared'

import { Button } from './button'

// Each language is offered in its own script and name, so these are not translated.
const offers = {
  ar: { next: 'en', text: 'EN', name: 'English' },
  en: { next: 'ar', text: 'ع', name: 'العربية' },
} as const

type LanguageToggleProps = {
  locale: Locale
  onChange(next: Locale): void
  /** Shows a spinner instead of the letters while the choice is being saved. */
  pending?: boolean
}

export function LanguageToggle({ locale, onChange, pending }: LanguageToggleProps) {
  const { next, text, name } = offers[locale]
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      lang={next}
      aria-label={name}
      loading={pending}
      onClick={() => onChange(next)}
      className="text-small font-extrabold"
    >
      {!pending && text}
    </Button>
  )
}
