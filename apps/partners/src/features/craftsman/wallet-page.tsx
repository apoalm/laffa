import { formatPrice } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../lib/use-now'
import { DashboardPage } from '../dashboard/page'
import { WalletParts } from '../wallet/wallet-parts'
import { useCraftShift } from './shift/shift'
import { SubscriptionCard } from './subscription-card'
import { daysLeft } from './subscription-text'

/** Free days that are left before money has to be there. */
const EARLY_DAYS = 3

/** What the craftsman has with Laffa, and how many months it pays for. */
export function CraftsmanWalletPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { userId, crafting, supportPhone } = useCraftShift()
  const { subscription } = crafting

  function hintFor(cents: number) {
    const { priceCents, renews, status } = subscription
    if (priceCents === null) return t('craftsman.subscription.noNeed')
    if (!renews) return undefined
    const count = Math.floor(cents / priceCents)
    if (count > 0) return t('craftsman.subscription.covers', { count })
    if (status === 'trial' && daysLeft(subscription, now) > EARLY_DAYS) return t('craftsman.subscription.noNeed')
    return t('craftsman.subscription.short', { amount: formatPrice(priceCents - cents, locale) })
  }
  return (
    <DashboardPage title={t('craftsman.nav.wallet')}>
      <WalletParts profileId={userId} hintFor={hintFor} addTo="/craftsman/wallet/add" supportPhone={supportPhone} side={<SubscriptionCard />} />
    </DashboardPage>
  )
}
