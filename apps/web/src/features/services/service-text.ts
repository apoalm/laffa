import { isServiceOpen, type MyServiceSummary } from '@laffa/api'
import { formatDay, nameIn } from '@laffa/shared'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

/** What a request is called: its trade and its number. */
export function useRequestName() {
  const { t } = useTranslation()
  const locale = useLocale()
  // The number stays in one piece in a line that runs from right to left.
  return ({ trade, number }: Pick<MyServiceSummary, 'trade' | 'number'>) => t('craft.requestOf', { trade: nameIn(locale, trade), number: `\u2066#${number}\u2069` })
}

/** For when it is or was. "Now" says nothing any more about one that is over. */
export function useServiceWhen() {
  const locale = useLocale()
  const { short } = useWhen()
  return (service: MyServiceSummary, now: number) =>
    service.timing === 'now' && !isServiceOpen(service.status) ? formatDay(service.createdAt, now, locale) : short(service, now)
}
