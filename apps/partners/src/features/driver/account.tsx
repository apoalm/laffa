import { cairoDayStart, cairoLastDayOf, formatDate, formatPhone, formatPrice, nameIn, type SessionProfile } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { LanguageRow } from '@laffa/web-core/components/language-row'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { PushDeviceCard } from '@laffa/web-core/push/device-card'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../lib/use-now'
import { Facts } from '../dashboard/detail'
import { DashboardPage } from '../dashboard/page'
import { SignOutButton } from '../dashboard/sign-out-button'
import { useShift } from './shift/shift'

/** Who the driver is for Laffa, and what they pay. Only an admin changes it. */
export function DriverAccount({ profile }: { profile: SessionProfile }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { driving, supportPhone } = useShift()
  const { center, freeUntil, feeCents } = driving
  const isFree = freeUntil !== null && Date.parse(freeUntil) > now
  const fee = t('driver.account.feeValue', { fee: formatPrice(feeCents, locale) })
  return (
    <DashboardPage title={t('driver.nav.account')}>
      <div className="flex flex-col gap-3 lg:max-w-3xl lg:rounded-xl lg:bg-card lg:p-5 lg:shadow-sm">
        <Facts
          facts={[
            [t('driver.account.name'), <bdi key="name">{profile.fullName}</bdi>],
            [t('account.phone'), profile.phone && <bdi key="phone" dir="ltr">{formatPhone(profile.phone)}</bdi>],
            [t('driver.account.center'), nameIn(locale, center)],
            [t('driver.account.freeUntil'), isFree && formatDate(cairoDayStart(cairoLastDayOf(freeUntil)), locale)],
            [t(isFree ? 'driver.account.feeAfter' : 'driver.account.fee'), fee],
          ]}
        />
        <p className="text-hint text-muted-foreground">{t('driver.account.fixed')}</p>
        <PushDeviceCard gets={t('push.gets.driver')} className="lg:border lg:shadow-none" />
        <Card className="shrink-0 p-0 lg:border lg:shadow-none">
          <LanguageRow />
        </Card>
        <SupportButton phone={supportPhone} variant="secondary" />
        <div className="lg:hidden">
          <SignOutButton variant="secondary" />
        </div>
      </div>
    </DashboardPage>
  )
}
