import { LanguageToggle } from '@laffa/ui/components/language-toggle'

import { useChangeLocale } from '../locale/use-change-locale'
import { useLocale } from '../locale/use-locale'

export function LanguageButton() {
  const { changeLocale, pending } = useChangeLocale()
  return <LanguageToggle locale={useLocale()} onChange={changeLocale} pending={pending} />
}
