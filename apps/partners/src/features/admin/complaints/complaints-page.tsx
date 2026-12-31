import { type ComplaintSummary, doneComplaintsQuery, openComplaintsQuery } from '@laffa/api'
import { formatDate, formatNumber, joinList, timeAgo } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { MessageSquareWarning } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Split } from '../../dashboard/split'
import { useRequestName } from '../../craftsman/jobs/job-state'
import { storeName } from '../../orders/route-text'
import { useRoleText } from '../money/money-parts'
import { type ComplaintTab, COMPLAINT_TABS, STATUS_LOOKS } from './complaint-look'

const HOUR = 3_600_000

function ComplaintRow({ complaint, tab }: { complaint: ComplaintSummary; tab: ComplaintTab }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const roleText = useRoleText()
  const now = useNow()
  const nameOf = useRequestName()
  const { status, at } = complaint
  const ago = timeAgo(at, now)
  return (
    <li className="rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        to="/admin/complaints/$complaintId"
        params={{ complaintId: complaint.id }}
        search={{ tab }}
        activeOptions={{ includeSearch: false }}
        className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 font-extrabold">{t(`admin.complaints.kind.${complaint.kind}`)}</span>{' '}
          {status === 'open' ? (
            <Badge variant={now - Date.parse(at) >= HOUR ? 'soldout' : 'soon'}>{ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDate(at, locale)}</Badge>
          ) : (
            <Badge variant={STATUS_LOOKS[status]}>{t(`admin.complaints.state.${status}`)}</Badge>
          )}
        </span>{' '}
        <span className="mt-1 block text-hint text-muted-foreground wrap-anywhere">
          {complaint.about === 'service'
            ? nameOf(complaint)
            : joinList(locale, [`${t('merchant.orders.order')} \u2066#${complaint.orderNumber}\u2069`, `\u2068${storeName(locale, complaint)}\u2069`])}
        </span>{' '}
        <span className="block text-hint text-muted-foreground wrap-anywhere">
          {joinList(locale, [`\u2068${complaint.reporterName}\u2069`, roleText(complaint.role)])}
        </span>
      </Link>
    </li>
  )
}

function Rows({ complaints, tab, children }: { complaints: readonly ComplaintSummary[]; tab: ComplaintTab; children?: ReactNode }) {
  const { t } = useTranslation()
  if (complaints.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={MessageSquareWarning} tone="navy" title={t(tab === 'open' ? 'admin.complaints.emptyOpen' : 'admin.complaints.emptyDone')} />
      </div>
    )
  }
  return (
    <>
      <ul className="flex flex-col gap-3">
        {complaints.map((complaint) => (
          <ComplaintRow key={complaint.id} complaint={complaint} tab={tab} />
        ))}
      </ul>
      {children}
    </>
  )
}

function OpenList() {
  const { data, error, isFetching, refetch } = useQuery(openComplaintsQuery(useSupabase()))
  if (data) return <Rows complaints={data} tab="open" />
  return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />
}

function DoneList() {
  const { t } = useTranslation()
  const { data, error, isFetching, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery(doneComplaintsQuery(useSupabase()))
  if (!data) return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />
  return (
    <Rows complaints={data.pages.flat()} tab="done">
      {hasNextPage && (
        <Button type="button" variant="secondary" block loading={isFetchingNextPage} onClick={() => void fetchNextPage()} className="mt-3">
          {t('common.loadMore')}
        </Button>
      )}
    </Rows>
  )
}

/** Problems with orders that wait for an answer, and those that have one. `detail` is the one that is open, if any. */
export function ComplaintsPage({ tab, detail }: { tab: ComplaintTab; detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { data: open = [] } = useQuery(openComplaintsQuery(useSupabase()))
  return (
    <Split
      title={t('admin.nav.complaints')}
      onBack={() => void navigate({ to: '/admin/more' })}
      toolbar={
        <ChoiceRow
          look="chips"
          label={t('admin.nav.complaints')}
          value={tab}
          options={COMPLAINT_TABS.map((value) => {
            const label = t(`admin.complaints.tabs.${value}`)
            return { value, label: value === 'open' && open.length > 0 ? `${label} ${formatNumber(open.length, locale)}` : label }
          })}
          onChange={(next) => void navigate({ to: '/admin/complaints', search: { tab: next }, replace: true })}
          className="shrink-0"
        />
      }
      list={tab === 'open' ? <OpenList /> : <DoneList />}
      detail={detail}
      empty={tab === 'done' || open.length > 0 ? t('errors.choice_required') : undefined}
    />
  )
}
