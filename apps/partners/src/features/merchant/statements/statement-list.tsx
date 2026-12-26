import { mySalesQuery, type Sales, statementsQuery } from '@laffa/api'
import { formatMonth, formatPrice, monthOf } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { useMyStore } from '../shell/my-store'

function MonthRow({ month, name, sales }: { month: string; name: string; sales: Sales }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <li>
      <Link
        to="/merchant/store/statements/$month"
        params={{ month }}
        data-month
        className="flex min-h-15 items-center gap-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold">{name}</span>
          <span className="block text-hint text-muted-foreground">
            {t('merchant.statements.line', { count: sales.ordersCount, sales: formatPrice(sales.salesCents, locale) })}
          </span>
        </span>
        <span className="shrink-0 font-extrabold">{formatPrice(sales.commissionCents, locale)}</span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground rtl:-scale-x-100" />
      </Link>
    </li>
  )
}

/** What each month cost the store. The one that runs is first, and not taken yet. */
export function StatementList() {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const now = useNow()
  const titleId = useId()
  const thisMonth = monthOf(new Date(now).toISOString())
  const queries = [useQuery(statementsQuery(client, useMyStore().id)), useQuery(mySalesQuery(client, thisMonth))] as const
  const [statements, sales] = queries
  if (!statements.data || !sales.data) {
    const failed = queries.find((query) => query.isError && !query.data)
    if (!failed) return <Loading />
    return (
      <LoadFailed
        error={failed.error}
        isRetrying={queries.some((query) => query.isFetching)}
        onRetry={() => queries.forEach((query) => void (query.isError && query.refetch()))}
      />
    )
  }
  const nameOf = (month: string) => formatMonth(month, now, locale)
  return (
    <Card>
      <h2 id={titleId} className="text-title font-extrabold">
        {t('merchant.statements.title')}
      </h2>
      <ul aria-labelledby={titleId} className="divide-y divide-sand-200">
        <MonthRow month={thisMonth} name={t('merchant.statements.now', { month: nameOf(thisMonth) })} sales={sales.data} />
        {statements.data.map((statement) => (
          <MonthRow key={statement.month} month={statement.month} name={nameOf(statement.month)} sales={statement} />
        ))}
      </ul>
      {statements.data.length === 0 && <p className="border-t border-sand-200 pt-3 text-small text-muted-foreground">{t('merchant.statements.empty')}</p>}
    </Card>
  )
}
