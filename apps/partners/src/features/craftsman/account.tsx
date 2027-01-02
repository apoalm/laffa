import { craftProfileQuery } from '@laffa/api'
import { formatPhone, joinList, nameIn, type SessionProfile } from '@laffa/shared'
import { Avatar } from '@laffa/ui/components/avatar'
import { Card } from '@laffa/ui/components/card'
import { LanguageRow } from '@laffa/web-core/components/language-row'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { PushDeviceCard } from '@laffa/web-core/push/device-card'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { imageUrl } from '../../env'
import { useNow } from '../../lib/use-now'
import { DetailPart, Facts } from '../dashboard/detail'
import { DashboardPage } from '../dashboard/page'
import { SignOutButton } from '../dashboard/sign-out-button'
import { useCraftShift } from './shift/shift'
import { useSubscriptionText } from './subscription-text'

/** Who the craftsman is for customers and for Laffa. Only an admin changes it. */
export function CraftsmanAccount({ profile }: { profile: SessionProfile }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const textOf = useSubscriptionText()
  const { crafting, supportPhone } = useCraftShift()
  const { data } = useQuery(craftProfileQuery(useSupabase(), profile.id))
  const name = profile.fullName ?? ''
  return (
    <DashboardPage title={t('craftsman.nav.account')}>
      <div className="flex flex-col gap-3 lg:max-w-3xl lg:rounded-xl lg:bg-card lg:p-5 lg:shadow-sm">
        <DetailPart>
          <div className="flex items-center gap-3">
            <Avatar name={name} src={data?.photoPath ? imageUrl(data.photoPath) : undefined} />
            <div className="min-w-0">
              <p className="font-extrabold wrap-anywhere">
                <bdi>{name}</bdi>
              </p>
              <p className="text-hint text-muted-foreground">{t('craftsman.account.photoHint')}</p>
            </div>
          </div>
        </DetailPart>
        <Facts
          facts={[
            [t('account.phone'), profile.phone && <bdi key="phone" dir="ltr">{formatPhone(profile.phone)}</bdi>],
            [t('driver.account.center'), nameIn(locale, crafting.center)],
            [t('craftsman.account.trades'), joinList(locale, crafting.trades.map((trade) => nameIn(locale, trade)))],
            [t('craftsman.account.subscription'), textOf(crafting.subscription, now).text],
          ]}
        />
        <p className="text-hint text-muted-foreground">{t('craftsman.account.fixed')}</p>
        <PushDeviceCard gets={t('push.gets.craftsman')} className="lg:border lg:shadow-none" />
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
