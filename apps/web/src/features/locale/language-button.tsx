import { LanguageToggle } from '@laffa/ui/components/language-toggle'

import { useChangeLocale } from './use-change-locale'
import { useLocale } from './use-locale'

export function LanguageButton() {
  return <LanguageToggle locale={useLocale()} onChange={useChangeLocale()} />
}
