import { Card } from '@laffa/ui/components/card'
import { useChangeLocale } from '@laffa/web-core/locale/use-change-locale'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { ChevronRight, Globe, LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsRow } from './settings-row'

/** There are two languages, so pressing the row switches to the other one. */
export function LanguageRow() {
  const { t } = useTranslation()
  const next = useLocale() === 'ar' ? 'en' : 'ar'
  const { changeLocale, pending } = useChangeLocale()
  return (
    <Card className="p-0">
      <button
        type="button"
        aria-busy={pending || undefined}
        aria-disabled={pending || undefined}
        onClick={() => !pending && changeLocale(next)}
        className="w-full cursor-pointer rounded-xl text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:cursor-default"
      >
        <SettingsRow icon={Globe} label={t('common.language')}>
          <span className="text-small text-muted-foreground">{t('common.languageName')}</span>
          {pending ? (
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
          ) : (
            <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
          )}
        </SettingsRow>
      </button>
    </Card>
  )
}
