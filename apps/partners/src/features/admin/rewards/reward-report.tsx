import { rewardReportQuery, rewardRulesQuery } from '@laffa/api'
import { formatMonth, formatPrice, lastMonths, monthOf, type RewardReport as Report } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { SelectField } from '@laffa/ui/components/select-field'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'

/** How far back an admin can look, with this month. */
const MONTHS = 24

function ReportCard({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="rounded-xl bg-card p-4 shadow-sm">
      <h2 id={titleId} className="text-title font-extrabold">{title}</h2>
      {children}
    </section>
  )
}

const LINE = 'flex justify-between gap-4 py-2.5'

function Lines({ rules }: { rules: Report['rules'] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data: stored = [] } = useQuery(rewardRulesQuery(useSupabase()))
  const nameOf = ({ ruleId, kind }: Report['rules'][number]) => {
    const title = t(`admin.rewards.${kind}.title`)
    const own = stored.find(({ id }) => id === ruleId)
    // Two rules of a kind have the same title.
    return own && rules.some((other) => other.kind === kind && other.ruleId !== ruleId) ? `${title} (${formatPrice(own.reward_cents, locale)})` : title
  }
  return (
    <dl className="divide-y divide-sand-200">
      {rules.map((rule) => (
        <div key={rule.ruleId} data-line className={LINE}>
          <dt className="text-muted-foreground">{t('admin.rewards.reportLine', { rule: nameOf(rule), count: rule.count })}</dt>
          <dd className="shrink-0">{formatPrice(rule.cents, locale)}</dd>
        </div>
      ))}
      <div data-line className={LINE}>
        <dt className="text-muted-foreground">{t('admin.rewards.total')}</dt>
        <dd className="shrink-0 font-extrabold">{formatPrice(rules.reduce((cents, rule) => cents + rule.cents, 0), locale)}</dd>
      </div>
    </dl>
  )
}

/** What the rewards of a month cost, and who got the most. */
export function RewardReport({ month: wanted }: { month: string | undefined }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const now = useNow()
  const months = [monthOf(new Date(now).toISOString()), ...lastMonths(now, MONTHS - 1)]
  const month = months.find((one) => one === wanted) ?? months[0]!
  const nameOf = (value: string) => formatMonth(`${value}-01`, now, locale)
  const { data: report, error, isFetching, refetch } = useQuery(rewardReportQuery(useSupabase(), month))
  return (
    <div className="flex flex-col gap-3 lg:gap-5">
      <Field label={t('admin.money.month')}>
        <SelectField
          value={month}
          options={months.map((value) => ({ value, label: nameOf(value) }))}
          onChange={(next: string) => void navigate({ to: '/admin/rewards', search: { month: next }, replace: true })}
          placeholder={t('admin.money.month')}
          title={t('admin.money.month')}
          closeLabel={t('common.close')}
        />
      </Field>
      <ReportCard title={t('admin.rewards.report', { month: nameOf(month) })}>
        {!report ? (
          error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading rows={1} />
        ) : report.rules.length === 0 ? (
          <p className="mt-2 text-muted-foreground">{t('admin.rewards.emptyReport')}</p>
        ) : (
          <Lines rules={report.rules} />
        )}
      </ReportCard>
      {report && report.top.length > 0 && (
        <ReportCard title={t('admin.rewards.top')}>
          <ul className="divide-y divide-sand-200">
            {report.top.map(({ customerId, name, cents }) => (
              <li key={customerId} className={LINE}>
                <Link
                  to="/admin/money/wallets/$profileId"
                  params={{ profileId: customerId }}
                  className="min-w-0 rounded-lg wrap-anywhere underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <bdi>{name}</bdi>
                </Link>
                <span className="shrink-0">{formatPrice(cents, locale)}</span>
              </li>
            ))}
          </ul>
        </ReportCard>
      )}
    </div>
  )
}
