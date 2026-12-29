import { CHAT_FILTERS, type ChatFilter, type PharmacyChat, pharmacyChatsQuery, pharmacyChatStatsQuery } from '@laffa/api'
import { formatDateTime, formatNumber } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { cn } from '@laffa/ui/lib/utils'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DetailPart } from '../../dashboard/detail'
import { OrderBadge } from '../orders/order-badge'

function Figure({ label, isBad, children }: { label: string; isBad?: boolean; children: ReactNode }) {
  return (
    <div className={cn('rounded-xl px-3.5 py-3', isBad ? 'bg-red-50 text-red-700' : 'bg-card shadow-sm lg:bg-background lg:shadow-none')}>
      <dt className={cn('text-hint', !isBad && 'text-muted-foreground')}>{label}</dt>
      <dd className="text-h3">{children}</dd>
    </div>
  )
}

function Row({ chat }: { chat: PharmacyChat }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isOpen = chat.orderStatus === null ? chat.status === 'pending' || chat.status === 'quoted' : ['accepted', 'driver_assigned', 'picked_up'].includes(chat.orderStatus)
  return (
    <li className="border-b border-sand-200 last:border-0">
      <Link
        to="/admin/orders/$orderId"
        params={{ orderId: chat.id }}
        search={{ tab: isOpen ? 'active' : 'done', view: 'chat' }}
        className="flex items-center gap-3 rounded-lg py-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-extrabold">
            <bdi>#{chat.number}</bdi>{' '}
            {chat.triedBy.map((by) => (
              <Badge key={by} variant="soldout">
                {t(`admin.partners.chats.tried.${by}`)}
              </Badge>
            ))}
          </span>{' '}
          <span className="block text-hint text-muted-foreground wrap-anywhere">
            <bdi>{chat.customerName}</bdi> · {formatDateTime(chat.createdAt, locale)}
          </span>
        </span>{' '}
        <OrderBadge work={chat.orderStatus === null ? { kind: 'prescription', status: chat.status, quotedAt: chat.hasQuote ? chat.createdAt : null } : { kind: 'order', status: chat.orderStatus }} />
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground rtl:-scale-x-100" />
      </Link>
    </li>
  )
}

/** How the prescriptions of a pharmacy end: whether they become orders here, and whether anybody tried to go around it. */
export function PharmacyChats({ storeId, filter, onFilter }: { storeId: string; filter: ChatFilter; onFilter(filter: ChatFilter): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const stats = useQuery(pharmacyChatStatsQuery(client, storeId))
  const list = useInfiniteQuery(pharmacyChatsQuery(client, storeId, filter))
  if (!stats.data) return stats.isError ? <LoadFailed error={stats.error} isRetrying={stats.isFetching} onRetry={() => void stats.refetch()} /> : <Loading />
  const { chats, orders, replySeconds, attempts } = stats.data
  if (chats === 0) return <p className="py-6 text-center text-muted-foreground">{t('admin.partners.chats.empty')}</p>
  const number = (value: number) => formatNumber(value, locale)
  const counts: Record<ChatFilter, number> = { all: chats, orders, none: chats - orders, attempts }
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Figure label={t('admin.partners.chats.total')}>{number(chats)}</Figure>
        <Figure label={t('admin.partners.chats.orders')}>
          {number(orders)} <span className="text-small">({number(Math.round((orders / chats) * 100))}%)</span>
        </Figure>
        <Figure label={t('admin.partners.chats.firstReply')}>
          {replySeconds === null ? '–' : t('admin.partners.chats.firstReplyValue', { count: Math.max(1, Math.round(replySeconds / 60)) })}
        </Figure>
        <Figure label={t('admin.partners.chats.attempts')} isBad={attempts > 0}>
          {number(attempts)}
        </Figure>
      </dl>
      <p className="text-hint text-muted-foreground">{t('admin.partners.chats.hint')}</p>
      <ChoiceRow
        look="chips"
        label={t('admin.partners.chats.tab')}
        value={filter}
        options={CHAT_FILTERS.map((value) => ({ value, label: t(`admin.partners.chats.filter.${value}`, { count: counts[value] }) }))}
        onChange={onFilter}
        className="shrink-0 max-lg:-mx-5 max-lg:px-5"
      />
      <DetailPart>
        {list.data ? (
          <ul>
            {list.data.pages.flat().map((chat) => (
              <Row key={chat.id} chat={chat} />
            ))}
          </ul>
        ) : list.isError ? (
          <LoadFailed error={list.error} isRetrying={list.isFetching} onRetry={() => void list.refetch()} />
        ) : (
          <Loading />
        )}
        {list.hasNextPage && (
          <Button variant="outline" block loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()} className="mt-3">
            {t('common.loadMore')}
          </Button>
        )}
      </DetailPart>
    </div>
  )
}
