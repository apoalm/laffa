import { cairoDaysAgo, formatShortDay } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { useNow } from './use-now'

/** A day that is over, inside a sentence: "yesterday", or its date. */
export function usePastDay() {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  return (iso: string) => (cairoDaysAgo(iso, now) === 1 ? t('ago.days', { count: 1 }).toLowerCase() : formatShortDay(iso, now, locale))
}
