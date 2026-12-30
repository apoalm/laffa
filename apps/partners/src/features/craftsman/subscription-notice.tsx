import { balanceQuery } from '@laffa/api'
import { formatPrice, formatShortDay } from '@laffa/shared'
import { Notice } from '@laffa/ui/components/notice'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Calendar } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../lib/use-now'
import { useCraftShift } from './shift/shift'
import { daysLeft, useSubscriptionText } from './subscription-text'

const NOTICE_DAYS = 3

/** The last three days of a subscription, above every page: what is about to be taken, or what is missing. */
export function SubscriptionNotice() {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const textOf = useSubscriptionText()
  const { userId, crafting } = useCraftShift()
  const { subscription } = crafting
  const { status, renews, priceCents, endsAt } = subscription
  const count = daysLeft(subscription, now)
  const isNear = status !== 'expired' && priceCents !== null && count > 0 && count <= NOTICE_DAYS
  // An admin may accept a top-up while the page is open.
  const { data: balance } = useQuery({ ...balanceQuery(useSupabase(), userId), enabled: isNear, refetchInterval: 60_000 })
  if (!isNear || balance === undefined) return null
  const date = formatShortDay(endsAt, now, locale)
  const missing = priceCents - balance
  const isRenewed = renews && missing <= 0
  return (
    <div className="mx-auto w-full max-w-phone shrink-0 px-5 pt-3 lg:mx-0 lg:max-w-none lg:px-6 lg:pt-4">
      <Notice
        tone={isRenewed ? 'info' : 'warning'}
        icon={isRenewed ? Calendar : undefined}
        title={t(isRenewed ? 'craftsman.subscription.renewsSoon' : 'craftsman.subscription.stopsSoon', { count })}
      >
        {isRenewed
          ? t('craftsman.subscription.renewsSoonBody', { price: formatPrice(priceCents, locale), date })
          : renews
            ? t('craftsman.subscription.stopsSoonBody', { amount: formatPrice(missing, locale), date })
            : textOf(subscription, now).text}
      </Notice>
    </div>
  )
}
