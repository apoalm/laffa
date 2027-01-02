import { nameIn } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { ChevronRight, MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePlace } from '../place/use-place'
import { SettingsRow } from '@laffa/web-core/components/settings-row'

export function TownRow() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { center } = usePlace()
  return (
    <Link
      to="/town"
      search={{ to: '/account' }}
      className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <SettingsRow icon={MapPin} label={t('profile.town')}>
        <span className="text-small text-muted-foreground">{center ? nameIn(locale, center) : t('place.town')}</span>
        <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
      </SettingsRow>
    </Link>
  )
}
