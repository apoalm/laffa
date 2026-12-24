import type { AppRole, SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { PageHeader } from '@laffa/ui/components/page-header'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { Page } from '@laffa/web-core/components/page'
import { Bike, type LucideIcon, ShieldCheck, Store, Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type Area = Exclude<AppRole, 'customer'>
const ICONS: Record<Area, LucideIcon> = { merchant: Store, driver: Bike, craftsman: Wrench, admin: ShieldCheck }

/** Holds the place of each role's own pages. */
export function AreaPage({ area, profile }: { area: Area; profile: SessionProfile | null }) {
  const { t } = useTranslation()
  const signOut = useSignOut({ goHome: true })
  const Icon = ICONS[area]
  return (
    <Page>
      <PageHeader title={t(`areas.${area}`)} backLabel={t('common.back')} end={<LanguageButton />} />
      <Card className="flex items-center gap-4 p-5">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
          <Icon aria-hidden className="size-7" />
        </span>
        <h2 className="min-w-0 text-h3 wrap-anywhere">
          <bdi>{profile?.fullName}</bdi>
        </h2>
      </Card>
      <Button variant="secondary" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('account.signOut')}
      </Button>
    </Page>
  )
}
