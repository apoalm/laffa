import { type WalletEntry, walletEntriesQuery } from '@laffa/api'
import { cairoDayStart, formatDateTime, formatMonth, formatPercent, formatPrice, formatShortDay } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { cn } from '@laffa/ui/lib/utils'
import { useInfiniteQuery } from '@tanstack/react-query'
import {
  FileText, Gift, HandCoins, type LucideIcon, PackageX, PenLine, Plus, ReceiptText, RefreshCw, ShoppingBag, TicketPercent, Trophy, Undo2, UserPlus, Wallet,
} from 'lucide-react'
import { Fragment, type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useSupabase } from '../lib/use-supabase'
import { useLocale } from '../locale/use-locale'
import { LoadFailed } from './load-failed'
import { Loading } from './loading'

const ICONS: Record<WalletEntry['type'], LucideIcon> = {
  topup: Plus, order_fee: ReceiptText, discount_compensation: TicketPercent, failed_order_compensation: PackageX, commission: FileText,
  subscription: RefreshCw, refund: Undo2, gift: Gift, order_reward: Trophy, referral_reward: UserPlus, order_payment: ShoppingBag,
  order_payment_return: Undo2, adjustment: PenLine, payout: HandCoins, store_refund: Undo2,
}

/** What moved, in words. */
function useEntryText() {
  const { t } = useTranslation()
  const locale = useLocale()
  return (entry: WalletEntry): { title: string; notes: ReactNode[] } => {
    // Apart from the text around it, or the sign would jump to the other side in Arabic.
    const number = `\u2066#${entry.orderNumber}\u2069`
    const reason = entry.reason && <bdi>{entry.reason}</bdi>
    switch (entry.type) {
      case 'commission': {
        const { statement } = entry
        const month = statement ? formatMonth(statement.month, Date.parse(entry.at), locale) : ''
        return {
          title: t('wallet.type.commission', { month }),
          notes: [statement && t('wallet.note.commission', { rate: `${formatPercent(statement.rateBps)}%`, sales: formatPrice(statement.salesCents, locale) })],
        }
      }
      case 'discount_compensation':
        return { title: t('wallet.type.discount_compensation', { number }), notes: [t('wallet.note.discount')] }
      case 'failed_order_compensation':
        return { title: t('wallet.type.failed_order_compensation', { number }), notes: [t('wallet.note.failed')] }
      case 'subscription': {
        const { period } = entry
        // The year of the entry is the one that nobody has to be told.
        const dayOf = (day: string) => formatShortDay(cairoDayStart(day), Date.parse(entry.at), locale)
        return { title: t('wallet.type.subscription'), notes: [period && t('wallet.note.subscription', { from: dayOf(period.from), to: dayOf(period.to) }), reason] }
      }
      default:
        return { title: t(`wallet.type.${entry.type}`, { number }), notes: [entry.method && <bdi>{t(`wallet.method.${entry.method}`)}</bdi>, reason] }
    }
  }
}

function Entry({ entry, byText }: { entry: WalletEntry; byText?(name: string): string }) {
  const locale = useLocale()
  const { title, notes } = useEntryText()(entry)
  const Icon = ICONS[entry.type]
  const isIn = entry.cents > 0
  const parts = [...notes, formatDateTime(entry.at, locale), byText && entry.byName && byText(entry.byName)].filter(Boolean)
  return (
    <li data-entry className="flex items-center gap-3 py-3">
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', isIn ? 'bg-teal-50 text-teal-700' : 'bg-navy-50 text-navy-600')}>
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-option font-extrabold">{title}</h3>
        <p className="text-hint text-muted-foreground wrap-anywhere">
          {parts.map((part, index) => (
            <Fragment key={index}>
              {index > 0 && ' · '}
              {part}
            </Fragment>
          ))}
        </p>
      </div>
      <p className={cn('shrink-0 font-extrabold', isIn && 'text-success')}>{`${isIn ? '+' : '−'} ${formatPrice(Math.abs(entry.cents), locale)}`}</p>
    </li>
  )
}

type WalletEntriesProps = {
  profileId: string
  emptyHint?: string
  /** Names the admin who wrote an entry. Only admins read it. */
  byText?(name: string): string
}

/** What went into a wallet and out of it, the newest first. */
export function WalletEntries({ profileId, emptyHint, byText }: WalletEntriesProps) {
  const { t } = useTranslation()
  const titleId = useId()
  const { data, error, isFetching, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery(
    walletEntriesQuery(useSupabase(), profileId),
  )
  if (!data) return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />
  const entries = data.pages.flat()
  if (entries.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={Wallet} title={t('wallet.empty')} description={emptyHint} />
      </div>
    )
  }
  return (
    <Card>
      <h2 id={titleId} className="text-title font-extrabold">
        {t('wallet.entries')}
      </h2>
      <ul aria-labelledby={titleId} className="divide-y divide-sand-200">
        {entries.map((entry) => (
          <Entry key={entry.id} entry={entry} byText={byText} />
        ))}
      </ul>
      {hasNextPage && (
        <Button type="button" variant="secondary" block loading={isFetchingNextPage} onClick={() => void fetchNextPage()} className="mt-2">
          {t('common.loadMore')}
        </Button>
      )}
    </Card>
  )
}
