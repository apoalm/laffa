import { commissionMonthQuery, type StoreMonth } from '@laffa/api'
import { formatMonth, formatNumber, formatPercent, formatPrice, lastMonths } from '@laffa/shared'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Field } from '@laffa/ui/components/field'
import { SelectField } from '@laffa/ui/components/select-field'
import { cn } from '@laffa/ui/lib/utils'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { DashboardPage } from '../../dashboard/page'
import { MoneyRow, MoneyTabs } from './money-parts'

/** How far back an admin can look. */
const MONTHS = 24

function Totals({ stores }: { stores: readonly StoreMonth[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const sum = (amountOf: (store: StoreMonth) => number) => formatPrice(stores.reduce((cents, store) => cents + amountOf(store), 0), locale)
  const totals = [
    ['sales', sum((store) => store.salesCents)],
    ['commission', sum((store) => store.commissionCents)],
    // What a wallet lacks now, whatever month it comes from.
    ['unpaid', sum((store) => Math.max(-store.balanceCents, 0))],
  ] as const
  return (
    <dl className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-3">
      {totals.map(([name, amount]) => (
        <div key={name} data-total className="rounded-xl bg-card px-4 py-3 shadow-sm">
          <dt className="text-hint text-muted-foreground">{t(`admin.money.${name}`)}</dt>
          <dd className={cn('text-h3', name === 'unpaid' && 'text-danger')}>{amount}</dd>
        </div>
      ))}
    </dl>
  )
}

/** With its sign, and red for a debt. */
function Balance({ cents }: { cents: number }) {
  const locale = useLocale()
  return <span className={cn('font-semibold', cents < 0 && 'text-danger')}>{`${cents < 0 ? '− ' : ''}${formatPrice(Math.abs(cents), locale)}`}</span>
}

const walletOf = (store: StoreMonth) => ({ to: '/admin/money/wallets/$profileId', params: { profileId: store.merchantId } }) as const
const COLUMNS = ['store', 'orders', 'sales', 'rate', 'commission', 'balance'] as const

function StoreTable({ stores }: { stores: readonly StoreMonth[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const nameOf = (column: (typeof COLUMNS)[number]) =>
    column === 'sales' || column === 'commission' ? t(`admin.money.${column}`) : t(`admin.money.columns.${column}`)
  return (
    <table className="w-full shrink-0 rounded-xl bg-card text-start shadow-sm">
      <thead>
        <tr className="border-b">
          {COLUMNS.map((column) => (
            <th key={column} scope="col" className="px-4 py-3 text-start text-small font-semibold text-muted-foreground">
              {nameOf(column)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-sand-200">
        {stores.map((store) => (
          <tr key={store.storeId}>
            <th scope="row" className="px-4 py-3 text-start font-extrabold wrap-anywhere">
              <Link {...walletOf(store)} className="rounded-lg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <bdi>{store.name}</bdi>
              </Link>
            </th>
            <td className="px-4 py-3">{formatNumber(store.ordersCount, locale)}</td>
            <td className="px-4 py-3">{formatPrice(store.salesCents, locale)}</td>
            <td className="px-4 py-3">
              <bdi dir="ltr">{`${formatPercent(store.rateBps)}%`}</bdi>
            </td>
            <td className="px-4 py-3 font-extrabold">{formatPrice(store.commissionCents, locale)}</td>
            <td className="px-4 py-3">
              <Balance cents={store.balanceCents} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The same numbers, where there is no room for a table. */
function StoreCards({ stores }: { stores: readonly StoreMonth[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <ul className="flex flex-col gap-3">
      {stores.map((store) => (
        <MoneyRow
          key={store.storeId}
          {...walletOf(store)}
          name={store.name}
          amount={formatPrice(store.commissionCents, locale)}
          lines={[
            t('merchant.statements.line', { count: store.ordersCount, sales: formatPrice(store.salesCents, locale) }),
            `${t('admin.money.columns.rate')}: \u2066${formatPercent(store.rateBps)}%\u2069`,
          ]}
          note={
            <>
              {t('admin.money.columns.balance')}: <Balance cents={store.balanceCents} />
            </>
          }
        />
      ))}
    </ul>
  )
}

/** What a month brought from every store. */
export function StatementsPage({ month: wanted }: { month: string | undefined }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const now = useNow()
  const months = lastMonths(now, MONTHS)
  const month = months.find((one) => one === wanted) ?? months[0]!
  const { data: stores, error, isFetching, refetch } = useQuery(commissionMonthQuery(useSupabase(), month))
  return (
    <DashboardPage title={t('admin.nav.money')}>
      <MoneyTabs tab="statements" />
      <div className="flex flex-col gap-3 lg:max-w-6xl lg:gap-4">
        <div className="lg:w-60">
          <Field label={t('admin.money.month')}>
            <SelectField
              value={month}
              options={months.map((value) => ({ value, label: formatMonth(`${value}-01`, now, locale) }))}
              onChange={(next: string) => void navigate({ to: '/admin/money/statements', search: { month: next }, replace: true })}
              placeholder={t('admin.money.month')}
              title={t('admin.money.month')}
              closeLabel={t('common.close')}
            />
          </Field>
        </div>
        {!stores ? (
          error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />
        ) : stores.length === 0 ? (
          <div className="py-8">
            <EmptyState icon={FileText} title={t('admin.money.emptyStatements')} />
          </div>
        ) : (
          <>
            <Totals stores={stores} />
            {isWide ? <StoreTable stores={stores} /> : <StoreCards stores={stores} />}
          </>
        )}
      </div>
    </DashboardPage>
  )
}
