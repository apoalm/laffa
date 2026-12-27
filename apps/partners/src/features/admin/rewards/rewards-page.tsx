import { rewardRulesQuery } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DashboardPage } from '../../dashboard/page'
import { RewardReport } from './reward-report'
import { NewRuleSheet, RuleCard } from './rule-card'

/** What customers get for more orders and for new customers, and what it cost. `month` is that of the report. */
export function RewardsPage({ month }: { month: string | undefined }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const [isAdding, setIsAdding] = useState(false)
  const { data: rules, dataUpdatedAt, error, isFetching, refetch } = useQuery(rewardRulesQuery(useSupabase()))
  return (
    <DashboardPage
      title={t('admin.nav.rewards')}
      onBack={() => void navigate({ to: '/admin/more' })}
      action={
        isWide && (
          <Button onClick={() => setIsAdding(true)}>
            <Plus aria-hidden />
            {t('admin.rewards.new')}
          </Button>
        )
      }
      headerAction={
        <Button variant="ghost" size="icon" aria-label={t('admin.rewards.new')} onClick={() => setIsAdding(true)}>
          <Plus aria-hidden />
        </Button>
      }
    >
      <div className="grid max-w-6xl grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5">
        <div className="flex flex-col gap-3 lg:gap-5">
          {rules ? (
            rules.map((rule) => <RuleCard key={rule.id} rule={rule} now={dataUpdatedAt} />)
          ) : error ? (
            <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} />
          ) : (
            <Loading />
          )}
        </div>
        <RewardReport month={month} />
      </div>
      {isAdding && <NewRuleSheet onClose={() => setIsAdding(false)} />}
    </DashboardPage>
  )
}
