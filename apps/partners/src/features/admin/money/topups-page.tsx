import { type AdminTopup, adminTopupsQuery } from '@laffa/api'
import { formatDate, formatPrice, nameIn, timeAgo } from '@laffa/shared'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Split } from '../../dashboard/split'
import { MoneyRow, MoneyTabs, useRoleText } from './money-parts'

function TopupRow({ topup }: { topup: AdminTopup }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const roleText = useRoleText()
  const ago = timeAgo(topup.at, useNow())
  const { person } = topup
  return (
    <MoneyRow
      to="/admin/money/topups/$topupId"
      params={{ topupId: topup.id }}
      name={person.name}
      amount={formatPrice(topup.cents, locale)}
      lines={[
        [roleText(person.role), person.center && nameIn(locale, person.center)].filter(Boolean).join(' · '),
        `\u2068${t(`wallet.method.${topup.method}`)}\u2069 · ${ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDate(topup.at, locale)}`,
      ]}
    />
  )
}

/** The transfers of partners that wait for an answer. `detail` is the one that is open, if any. */
export function TopupsPage({ detail }: { detail: ReactNode }) {
  const { t } = useTranslation()
  const { data: topups, error, isFetching, refetch } = useQuery(adminTopupsQuery(useSupabase()))
  return (
    <Split
      title={t('admin.nav.money')}
      toolbar={<MoneyTabs tab="topups" />}
      list={
        !topups ? (
          error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />
        ) : topups.length === 0 ? (
          <div className="py-8">
            <EmptyState icon={Wallet} title={t('admin.money.emptyTopups')} />
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {topups.map((topup) => (
              <TopupRow key={topup.id} topup={topup} />
            ))}
          </ul>
        )
      }
      detail={detail}
      empty={topups?.length ? t('admin.money.pick') : undefined}
    />
  )
}
