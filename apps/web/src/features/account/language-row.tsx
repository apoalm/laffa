import { Card } from '@laffa/ui/components/card'
import { ChevronRight, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useChangeLocale } from '../locale/use-change-locale'
import { useLocale } from '../locale/use-locale'
import { SettingsRow } from './settings-row'

/** There are two languages, so pressing the row switches to the other one. */
export function LanguageRow() {
  const { t } = useTranslation()
  const locale = useLocale()
  const changeLocale = useChangeLocale()
  return (
    <Card className="p-0">
      <button
        type="button"
        onClick={() => changeLocale(locale === 'ar' ? 'en' : 'ar')}
        className="w-full cursor-pointer rounded-xl text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <SettingsRow icon={Globe} label={t('common.language')}>
          <span className="text-small text-muted-foreground">{t('common.languageName')}</span>
          <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
        </SettingsRow>
      </button>
    </Card>
  )
}
