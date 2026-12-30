import { cairoDayStart, dayName, type DayPeriod, formatDay, type ServiceTiming } from '@laffa/shared'
import { useTranslation } from 'react-i18next'

import { useLocale } from '../locale/use-locale'

type When = { timing: ServiceTiming; on: string | null; period: DayPeriod | null }

/** When a craftsman comes. `short` is for a badge or a list, and `words` stands in a sentence. */
export function useWhen() {
  const { t } = useTranslation()
  const locale = useLocale()
  const dayOf = (day: string, now: number) => {
    const name = dayName(day, now)
    return name ? t(name) : formatDay(cairoDayStart(day), now, locale)
  }
  return {
    short({ on, period }: When, now: number) {
      if (!on || !period) return t('craft.now')
      const text = t('craft.when', { day: dayOf(on, now), period: t(`craft.period.${period}`), hours: t(`craft.hours.${period}`) })
      return text.charAt(0).toUpperCase() + text.slice(1)
    },
    words: ({ on, period }: When, now: number) => (on && period ? t(`craft.words.${period}`, { day: dayOf(on, now) }) : t('craft.now')),
  }
}
