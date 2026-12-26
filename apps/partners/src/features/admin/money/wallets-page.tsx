import { WALLET_SIDES, type WalletSide, type WalletSummary, walletsQuery } from '@laffa/api'
import { cairoDayOf, cairoDayStart, formatDate, formatPrice, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Input } from '@laffa/ui/components/input'
import { cn } from '@laffa/ui/lib/utils'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { Search, SearchX, Wallet } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Split } from '../../dashboard/split'
import { MoneyRow, MoneyTabs, useRoleText } from './money-parts'

export type WalletSearch = { side: WalletSide; query?: string }

function WalletRow({ wallet, search }: { wallet: WalletSummary; search: WalletSearch }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const roleText = useRoleText()
  const { cents, lastTopupAt } = wallet
  const lastTopup = lastTopupAt
    ? t('admin.money.lastTopup', { date: formatDate(cairoDayStart(cairoDayOf(lastTopupAt)), locale) })
    : t('admin.money.neverTopup')
  return (
    <MoneyRow
      to="/admin/money/wallets/$profileId"
      params={{ profileId: wallet.id }}
      search={search}
      name={wallet.name}
      amount={<span className={cn(cents < 0 && 'text-danger')}>{`${cents < 0 ? '− ' : ''}${formatPrice(Math.abs(cents), locale)}`}</span>}
      lines={[
        [roleText(wallet.role), wallet.center && nameIn(locale, wallet.center)].filter(Boolean).join(' · '),
        // Customers never send money.
        ...(wallet.role === 'customer' ? [] : [lastTopup]),
      ]}
    />
  )
}

function WalletList({ side, query }: WalletSearch) {
  const { t } = useTranslation()
  // A search is among everybody: whoever is looked for may owe nothing.
  const wallets = useInfiniteQuery(walletsQuery(useSupabase(), { side: query ? 'all' : side, query: query ?? '' }))
  if (!wallets.data) {
    if (!wallets.isError) return <Loading />
    return <LoadFailed error={wallets.error} isRetrying={wallets.isFetching} onRetry={() => void wallets.refetch()} />
  }
  const found = wallets.data.pages.flat()
  if (found.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={query ? SearchX : Wallet} title={t(query ? 'admin.money.noResults' : 'admin.money.emptyWallets')} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {found.map((wallet) => (
          <WalletRow key={wallet.id} wallet={wallet} search={{ side, query }} />
        ))}
      </ul>
      {wallets.hasNextPage && (
        <Button variant="outline" block loading={wallets.isFetchingNextPage} onClick={() => void wallets.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  )
}

/** So that a name is asked for, and not each of its letters. */
const PAUSE_MS = 250

/** The text is in the address, a moment behind the typing. */
function WalletSearchField({ query, onChange }: { query: string | undefined; onChange(query: string | undefined): void }) {
  const { t } = useTranslation()
  // What is typed, as it is typed: the address has it without the space that may still be followed by a name.
  const [draft, setDraft] = useState<string | null>(null)
  const [sent, setSent] = useState(query)
  const [seen, setSeen] = useState(query)
  if (query !== seen) {
    setSeen(query)
    // Somebody pressed something else, or went back. The address decides.
    if (query !== sent) setDraft(null)
  }
  useEffect(() => {
    if (draft === null) return
    const timer = setTimeout(() => {
      const next = draft.trim() || undefined
      setSent(next)
      onChange(next)
    }, PAUSE_MS)
    return () => clearTimeout(timer)
  }, [draft, onChange])
  return (
    <div className="relative shrink-0 lg:w-75">
      <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-4 my-auto size-5 text-muted-foreground" />
      <Input
        type="search"
        dir="auto"
        aria-label={t('admin.money.search')}
        placeholder={t('admin.money.search')}
        autoComplete="off"
        maxLength={60}
        value={draft ?? query ?? ''}
        onChange={(event) => setDraft(event.target.value)}
        className="ps-12"
      />
    </div>
  )
}

/** Who owes Laffa, whom Laffa owes, and everybody else. `detail` is the wallet that is open, if any. */
export function WalletsPage({ side, query, detail }: WalletSearch & { detail: ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { profileId } = useParams({ strict: false })
  // What is open stays open while somebody looks for the next one.
  const search = useCallback(
    (next: string | undefined) =>
      void (profileId
        ? navigate({ to: '/admin/money/wallets/$profileId', params: { profileId }, search: { side, query: next }, replace: true })
        : navigate({ to: '/admin/money/wallets', search: { side, query: next }, replace: true })),
    [navigate, side, profileId],
  )
  return (
    <Split
      title={t('admin.nav.money')}
      toolbar={
        <>
          <MoneyTabs tab="wallets" />
          <div className="flex shrink-0 flex-col gap-3 lg:max-w-6xl lg:flex-row-reverse lg:items-center lg:justify-between lg:gap-4">
            <WalletSearchField query={query} onChange={search} />
            <ChoiceRow
              look="chips"
              label={t('admin.money.tabs.wallets')}
              value={query ? null : side}
              options={WALLET_SIDES.map((value) => ({ value, label: t(`admin.money.filter.${value}`) }))}
              onChange={(next) => void navigate({ to: '/admin/money/wallets', search: { side: next }, replace: true })}
              className="shrink-0 max-lg:-mx-5 max-lg:px-5"
            />
          </div>
        </>
      }
      list={<WalletList side={side} query={query} />}
      detail={detail}
      empty={t('admin.money.pick')}
    />
  )
}
