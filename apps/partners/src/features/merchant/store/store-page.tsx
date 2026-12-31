import { balanceQuery, MY_STORE_KEY } from '@laffa/api'
import { formatPrice, storeStatus } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { cn } from '@laffa/ui/lib/utils'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { ChevronRight, Clock, Pencil, Star, User, Wallet } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useNow } from '../../../lib/use-now'
import { DashboardPage } from '../../dashboard/page'
import { SignOutButton } from '../../dashboard/sign-out-button'
import { WalletParts } from '../../wallet/wallet-parts'
import { OwnReviews } from '../../reviews/review-list'
import { Score } from '../../reviews/score'
import { StatementList } from '../statements/statement-list'
import { useMyStore } from '../shell/my-store'
import { SetupCard, useSetup } from '../shell/setup-card'
import { Account } from './account'
import { StoreDetails } from './store-details'
import { StoreHours } from './store-hours'
import { StatusCard, statusLine } from './store-status'

const PARTS = [
  { part: 'details', to: '/merchant/store/details', icon: Pencil },
  { part: 'hours', to: '/merchant/store/hours', icon: Clock },
  { part: 'reviews', to: '/merchant/store/reviews', icon: Star },
  { part: 'wallet', to: '/merchant/store/wallet', icon: Wallet },
  { part: 'account', to: '/merchant/store/account', icon: User },
] as const
type Part = (typeof PARTS)[number]['part']

const app = getRouteApi('/_app/merchant')

/** What the merchant owes, if they do. */
function Debt({ profileId }: { profileId: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data = 0 } = useQuery(balanceQuery(useSupabase(), profileId))
  if (data >= 0) return null
  return <span className="ms-auto text-end text-hint font-normal text-danger">{t('merchant.store.owes', { amount: formatPrice(-data, locale) })}</span>
}

/** The store is read once, and reviews come while its page stays open, so the average is read again with them. */
function StoreReviews() {
  const { t } = useTranslation()
  const { id, rating, ratingCount } = useMyStore()
  const queryClient = useQueryClient()
  useEffect(() => void queryClient.invalidateQueries({ queryKey: MY_STORE_KEY }), [queryClient])
  return (
    <>
      {rating !== null && <Score rating={rating}>{t('craft.reviews', { count: ratingCount })}</Score>}
      <OwnReviews kind="store" id={id} />
    </>
  )
}

/** On a phone each part is a page of its own, and this leads to them. */
function PartLinks({ profileId }: { profileId?: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const store = useMyStore()
  const status = storeStatus(store.hours, false, useNow())
  return (
    <Card className="py-0">
      <ul className="divide-y divide-sand-200">
        {PARTS.map(({ part, to, icon: Icon }) => (
          <li key={part}>
            <Link
              to={to}
              className="flex min-h-14 items-center gap-3 font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <Icon aria-hidden className="size-5 shrink-0 text-navy-600" />
              {t(`merchant.store.${part}`)}
              {part === 'hours' && (
                <span className="ms-auto text-end text-hint font-normal text-muted-foreground">{statusLine(t, locale, status)}</span>
              )}
              {part === 'reviews' && store.rating !== null && (
                <span className="ms-auto text-end text-hint font-normal text-muted-foreground">
                  {t('merchant.store.rating', { rating: store.rating.toFixed(1), count: store.ratingCount })}
                </span>
              )}
              {part === 'wallet' && profileId && <Debt profileId={profileId} />}
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground not-[span+&]:ms-auto rtl:-scale-x-100" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Everything about the store itself. A wide screen shows its parts as tabs. */
export function StorePage({ part }: { part: Part | 'home' }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const { profile, supportPhone } = app.useRouteContext({ select: (context) => context.bootstrap })
  const setup = useSetup()
  const hasHours = useMyStore().hours.length > 0
  const isHome = part === 'home'

  // The tabs always have one that is open, and its address stays if the window gets smaller.
  useEffect(() => {
    if (isWide && isHome) void navigate({ to: '/merchant/store/details', replace: true })
  }, [isWide, isHome, navigate])

  const showsStatus = isHome || (isWide && part !== 'account' && part !== 'wallet' && part !== 'reviews')
  return (
    <DashboardPage
      title={isWide || isHome ? t('merchant.nav.store') : t(`merchant.store.${part}`)}
      onBack={isHome ? undefined : () => void navigate({ to: '/merchant/store' })}
    >
      {isWide && (
        <ChoiceRow
          look="chips"
          label={t('merchant.nav.store')}
          value={isHome ? 'details' : part}
          options={PARTS.map((one) => ({ value: one.part, label: t(`merchant.store.${one.part}`) }))}
          onChange={(next) => void navigate({ to: PARTS.find((one) => one.part === next)!.to, replace: true })}
          className="shrink-0"
        />
      )}
      <div key="content" className={cn('flex flex-1 flex-col gap-3 lg:flex-none lg:gap-4', part !== 'wallet' && 'lg:max-w-3xl')}>
        {/* Without the menu it is not known what is missing, but a store with hours can always be closed. */}
        {showsStatus && (setup && !setup.isDone ? <SetupCard steps={setup.steps} /> : hasHours && <StatusCard />)}
        <div key={part} className="flex flex-1 flex-col gap-3 lg:flex-none">
          {part === 'details' && <StoreDetails />}
          {part === 'hours' && <StoreHours />}
          {part === 'reviews' && <StoreReviews />}
          {part === 'wallet' && profile && (
            <WalletParts
              profileId={profile.id}
              hintFor={(cents) => (cents < 0 ? t('wallet.storeOwes') : undefined)}
              addTo="/merchant/store/wallet/add"
              supportPhone={supportPhone}
            >
              <StatementList />
            </WalletParts>
          )}
          {part === 'account' && profile && <Account profile={profile} />}
          {isHome && !isWide && (
            <>
              <PartLinks profileId={profile?.id} />
              <SignOutButton variant="secondary" />
            </>
          )}
        </div>
      </div>
    </DashboardPage>
  )
}
