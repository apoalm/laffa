import { partnersQuery, type PartnerSummary, type PartnerTab } from '@laffa/api'
import { formatDate, joinList, nameIn, timeAgo } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { UserCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { RoleIcon } from './role'

function PartnerRow({ partner, tab, now }: { partner: PartnerSummary; tab: PartnerTab; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { id, role, name, storeName, center, submittedAt } = partner
  const ago = timeAgo(submittedAt, now)
  return (
    <li>
      <Link
        to="/admin/partners/$partnerId"
        params={{ partnerId: id }}
        search={{ tab }}
        className="flex items-center gap-3 rounded-xl border-2 border-transparent bg-card p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-navy-800"
      >
        <RoleIcon role={role} />
        <span className="min-w-0 flex-1">
          <span className="block leading-6 font-extrabold wrap-anywhere">
            <bdi>{storeName ?? name}</bdi>
          </span>{' '}
          <span className="block text-hint text-muted-foreground">
            {joinList(locale, [t(`common.role.${role}`), ...(center ? [nameIn(locale, center)] : [])])}
          </span>
        </span>
        {tab === 'waiting' && (
          <time dateTime={submittedAt} className="shrink-0 text-hint text-muted-foreground">
            {ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDate(submittedAt, locale)}
          </time>
        )}
      </Link>
    </li>
  )
}

export function PartnerList({ tab }: { tab: PartnerTab }) {
  const { t } = useTranslation()
  const list = useInfiniteQuery(partnersQuery(useSupabase(), tab))
  if (!list.data) {
    if (!list.isError) return <Loading />
    return <LoadFailed error={list.error} isRetrying={list.isFetching} onRetry={() => void list.refetch()} />
  }

  const partners = list.data.pages.flat()
  if (partners.length === 0) {
    const isWaiting = tab === 'waiting'
    return (
      <div className="py-8">
        <EmptyState
          icon={UserCheck}
          tone="navy"
          title={t(isWaiting ? 'admin.partners.empty.waiting' : 'admin.partners.empty.other')}
          description={isWaiting ? t('admin.partners.empty.waitingBody') : undefined}
        />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {partners.map((partner) => (
          <PartnerRow key={partner.id} partner={partner} tab={tab} now={list.dataUpdatedAt} />
        ))}
      </ul>
      {list.hasNextPage && (
        <Button variant="outline" block loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  )
}
