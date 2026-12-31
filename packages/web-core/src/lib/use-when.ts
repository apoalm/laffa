import { cairoDayStart, dayName, type DayPeriod, formatDay, formatNumber, type ServiceTiming } from '@laffa/shared'
import { useTranslation } from 'react-i18next'

import { useLocale } from '../locale/use-locale'

type When = { timing: ServiceTiming; on: string | null; period: DayPeriod | null }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** When a craftsman comes. `short` is for a badge or a list, and `words` stands in a sentence. `chip` is a day to choose. */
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
      return capital(t('craft.when', { day: dayOf(on, now), period: t(`craft.period.${period}`), hours: t(`craft.hours.${period}`) }))
    },
    chip(day: string, now: number) {
      const name = dayName(day, now)
      if (!name) return formatDay(cairoDayStart(day), now, locale)
      if (name === 'craft.day.today' || name === 'craft.day.tomorrow') return capital(t(name))
      // "السبت 2" and "Sat 2".
      return `${locale === 'ar' ? t(name) : t(name).slice(0, 3)} ${formatNumber(Number(day.slice(-2)), locale)}`
    },
    words: ({ on, period }: When, now: number) => (on && period ? t(`craft.words.${period}`, { day: dayOf(on, now) }) : t('craft.now')),
  }
}
