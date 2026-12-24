import { LanguageToggle } from '@laffa/ui/components/language-toggle'

import { useChangeLocale } from './use-change-locale'
import { useLocale } from './use-locale'

export function LanguageButton() {
  const { changeLocale, pending } = useChangeLocale()
  return <LanguageToggle locale={useLocale()} onChange={changeLocale} pending={pending} />
}
