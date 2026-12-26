import { cairoDayStart, cairoLastDayOf, formatDate, formatPrice } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../lib/use-now'
import { DashboardPage } from '../dashboard/page'
import { WalletParts } from '../wallet/wallet-parts'
import { useShift } from './shift/shift'

/** What the driver has with Laffa, and how far it goes. */
export function DriverWalletPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { userId, driving, supportPhone } = useShift()
  const { feeCents, freeUntil } = driving
  const fee = formatPrice(feeCents, locale)

  function hintFor(cents: number) {
    if (freeUntil !== null && Date.parse(freeUntil) > now) {
      return t('wallet.free', { date: formatDate(cairoDayStart(cairoLastDayOf(freeUntil)), locale), fee })
    }
    if (feeCents === 0) return undefined
    const count = Math.floor(cents / feeCents)
    return count > 0 ? t('wallet.covers', { count, fee }) : t('wallet.coversNone', { fee })
  }
  return (
    <DashboardPage title={t('wallet.title')}>
      <WalletParts profileId={userId} hintFor={hintFor} addTo="/driver/wallet/add" supportPhone={supportPhone} />
    </DashboardPage>
  )
}
