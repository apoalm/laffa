import { platformSettingsQuery, publicSettingsQuery } from '@laffa/api'
import { Card } from '@laffa/ui/components/card'
import { LanguageRow } from '@laffa/web-core/components/language-row'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { PushDeviceCard } from '@laffa/web-core/push/device-card'
import { useQueries } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { DashboardPage } from '../../dashboard/page'
import { AfterCard } from './after-card'
import { GeneralCard } from './general-card'
import { LimitsCard } from './limits-card'
import { MoneyCard } from './money-card'
import { TopupCard } from './topup-card'

/** What is the same in every center. The limits of one center are among the places. */
export function SettingsPage() {
  const { t } = useTranslation()
  const client = useSupabase()
  const navigate = useNavigate()
  const queries = useQueries({ queries: [publicSettingsQuery(client), platformSettingsQuery(client)] })
  const [general, platform] = queries
  const failed = queries.find((query) => query.isError && !query.data)
  return (
    <DashboardPage title={t('admin.nav.settings')} onBack={() => void navigate({ to: '/admin/more' })}>
      {general.data && platform.data ? (
        <div className="grid max-w-6xl items-start gap-3 lg:grid-cols-2 lg:gap-5">
          <div className="flex flex-col gap-3 lg:gap-5">
            <PushDeviceCard gets={t('push.gets.admin')} offText={t('push.offAdmin')} hasPhoneHint={false} />
            {/* Theirs, and not the one that new visitors start with, which stands below. */}
            <Card className="shrink-0 p-0">
              <LanguageRow hint={t('admin.settings.ownLanguage')} />
            </Card>
            <GeneralCard settings={general.data} />
            <LimitsCard settings={platform.data} />
          </div>
          <div className="flex flex-col gap-3 lg:gap-5">
            <MoneyCard settings={platform.data} />
            <TopupCard settings={platform.data} />
            <AfterCard settings={platform.data} />
          </div>
        </div>
      ) : failed ? (
        <LoadFailed
          error={failed.error}
          isRetrying={queries.some((query) => query.isFetching)}
          onRetry={() => void Promise.all(queries.filter((query) => query.isError).map((query) => query.refetch()))}
        />
      ) : (
        <Loading />
      )}
    </DashboardPage>
  )
}
