import { balanceQuery, COMPLAINTS_KEY, type Customer, customerQuery, setAccountStatus } from '@laffa/api'
import { formatDate, formatNumber, formatPrice, joinList, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { User } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Detail, DetailPart, Facts } from '../../dashboard/detail'
import { DashboardPage } from '../../dashboard/page'
import { useChange } from '../../dashboard/use-change'
import { CallLink } from '../../orders/call-link'

function Balance({ id }: { id: string }) {
  const locale = useLocale()
  const { t } = useTranslation()
  const { data, isError } = useQuery(balanceQuery(useSupabase(), id))
  if (data === undefined) return isError ? t('common.loadFailed') : null
  return (
    <Link
      to="/admin/money/wallets/$profileId"
      params={{ profileId: id }}
      className="rounded-lg underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {formatPrice(data, locale)}
    </Link>
  )
}

function OpenCustomer({ customer, onBack }: { customer: Customer; onBack(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const client = useSupabase()
  const [isAsking, setIsAsking] = useState(false)
  const { id, isSuspended } = customer
  const name = `\u2068${customer.name}\u2069`
  const change = useChange(COMPLAINTS_KEY, (status: 'active' | 'suspended') => setAccountStatus(client, id, status), {
    onDone(status) {
      setIsAsking(false)
      toast.success(t(status === 'suspended' ? 'admin.customer.suspendDone' : 'admin.customer.restored'))
    },
  })
  const badge = <Badge variant={isSuspended ? 'soldout' : 'open'}>{t(isSuspended ? 'admin.customer.suspended' : 'admin.customer.active')}</Badge>
  const number = (count: number) => formatNumber(count, locale)
  return (
    // Nothing stands beside it that would lead back.
    <DashboardPage title={customer.name} bare={!isWide} action={<Button variant="secondary" onClick={onBack}>{t('common.back')}</Button>}>
      <div className="flex max-w-2xl flex-1 flex-col lg:flex-none">
        <Detail
          title={<bdi>{customer.name}</bdi>}
          hideTitle
          badge={badge}
          footer={
            isSuspended ? (
              <Button variant="outline" block loading={change.isPending} onClick={() => change.mutate('active')}>
                {t('admin.customer.restore')}
              </Button>
            ) : (
              <Button variant="outline" block onClick={() => setIsAsking(true)} className="text-danger">
                {t('admin.customer.suspend')}
              </Button>
            )
          }
          onClose={onBack}
        >
          <DetailPart>
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
                <User aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold wrap-anywhere">
                  <bdi>{customer.name}</bdi>
                </p>
                <p className="text-small text-muted-foreground">
                  {joinList(locale, [t('admin.customer.since', { date: formatDate(customer.since, locale) }), ...(customer.center ? [nameIn(locale, customer.center)] : [])])}
                </p>
              </div>
              {isWide && badge}
            </div>
          </DetailPart>
          <Facts
            facts={[
              [t('admin.customer.delivered'), number(customer.delivered)],
              [t('admin.customer.failed'), <span key="failed" className={customer.failed > 0 ? 'text-danger' : undefined}>{number(customer.failed)}</span>],
              [t('admin.customer.jobs'), number(customer.jobs)],
              [t('admin.customer.cancelledJobs'), <span key="cancelled" className={customer.cancelledJobs > 0 ? 'text-danger' : undefined}>{number(customer.cancelledJobs)}</span>],
              [t('admin.customer.complaints'), number(customer.complaints)],
              [t('admin.customer.balance'), <Balance key="balance" id={id} />],
            ]}
          />
          {customer.phone && (
            <div className="flex">
              <CallLink phone={customer.phone} label={t('admin.orders.callFor', { name: customer.name })} />
            </div>
          )}
        </Detail>
      </div>
      <ConfirmSheet
        open={isAsking && !isSuspended}
        onOpenChange={setIsAsking}
        title={t('admin.customer.suspendTitle', { name })}
        hint={t('admin.customer.suspendBody')}
        confirmLabel={t('admin.customer.suspend')}
        cancelLabel={t('common.back')}
        danger
        pending={change.isPending}
        onConfirm={() => change.mutate('suspended')}
      />
    </DashboardPage>
  )
}

/** Somebody who orders, and whether they may go on. */
export function CustomerPage({ id }: { id: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const navigate = useNavigate()
  const { data, error, isFetching, refetch } = useQuery(customerQuery(useSupabase(), id))
  // They come here from an order, a complaint or a wallet.
  const back = () => (router.history.canGoBack() ? router.history.back() : void navigate({ to: '/admin/orders' }))
  if (data) return <OpenCustomer customer={data} onBack={back} />
  return (
    <DashboardPage title={t('admin.money.role.customer')} onBack={back}>
      {error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />}
    </DashboardPage>
  )
}
