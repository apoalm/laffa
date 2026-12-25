import { statusOf, type StorePage } from '@laffa/api'
import { opensText, spokenTime, type StoreStatus } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { ClosedLine } from '../browse/store-look'
import { usePlace } from '../place/use-place'
import { useNow } from '../shell/use-now'

/** Whether something can be put in the cart, and why not. */
export function useOrdering(store: Pick<StorePage, 'hours' | 'isPaused' | 'center'>) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { place } = usePlace()
  const status = statusOf(store, now)
  const isElsewhere = place !== null && place.centerId !== store.center.id
  return { now, status, isElsewhere, canOrder: status.state === 'open' && !isElsewhere, opens: opensText(t, status, now, locale) }
}

/** Open until when, or closed until when. */
export function StatusLine({ status, now }: { status: StoreStatus; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (status.state !== 'open') return <ClosedLine status={status} now={now} />
  return (
    <span className="flex items-center gap-2 text-small font-extrabold text-success">
      <span aria-hidden className="ms-1 size-2 shrink-0 rounded-full bg-teal-500 ring-3 ring-teal-100" />
      {status.closesAt ? t('store.closesAt', { time: spokenTime(t, status.closesAt, locale) }) : t('store.open')}
    </span>
  )
}
