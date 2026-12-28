import { ADMIN_MONEY_KEY, type AdminTopup, adminTopupQuery, adminTopupsQuery, balanceQuery, lastTopupsQuery, reviewTopup, WALLET_KEY } from '@laffa/api'
import { AppError, formatDateTime, formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Detail, Facts } from '../../dashboard/detail'
import { Box } from '../../orders/box'
import { CallLink } from '../../orders/call-link'
import { ReasonSheet } from '../../orders/reason-sheet'
import { PrivatePhoto } from '../../../components/photo'
import { OwnerBadge } from './money-parts'

/** The same photo may come for a second time. */
function LastTopups({ topup }: { topup: AdminTopup }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const { data, error, isFetching, refetch } = useQuery(lastTopupsQuery(useSupabase(), { profileId: topup.person.id, exceptId: topup.id }))
  // Nobody may approve without knowing that there was something to compare.
  if (!data) return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />
  return (
    <Box>
      <section aria-labelledby={titleId}>
        <h3 id={titleId} className="font-extrabold">
          {t('admin.money.last')}
        </h3>
        {data.length === 0 ? (
          <p className="text-small text-muted-foreground">{t('admin.money.lastNone')}</p>
        ) : (
          <>
            <ul className="divide-y divide-sand-200">
              {data.map((one) => (
                <li key={one.id} className="flex items-center gap-3 py-2 text-small">
                  <span className="min-w-0 flex-1 text-muted-foreground">{`${formatDateTime(one.at, locale)} · ${t(`wallet.method.${one.method}`)}`}</span>{' '}
                  {one.status === 'pending' && <Badge variant="soon">{t('wallet.reviewing')}</Badge>}
                  {one.status === 'rejected' && <Badge variant="soldout">{t('admin.partners.tabs.rejected')}</Badge>}{' '}
                  <span className="shrink-0 font-extrabold">{formatPrice(one.cents, locale)}</span>
                </li>
              ))}
            </ul>
            <p className="text-hint text-muted-foreground">{t('admin.money.lastHint')}</p>
          </>
        )}
      </section>
    </Box>
  )
}

const REASONS = ['amount', 'missing', 'repeated'] as const

function Review({ topup, onClose }: { topup: AdminTopup; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const isWide = useIsWide()
  const [asking, setAsking] = useState<'approve' | 'reject' | null>(null)
  const { person } = topup
  const { data: balance, isError: isBalanceMissing } = useQuery(balanceQuery(client, person.id))
  const amount = formatPrice(topup.cents, locale)
  const name = `\u2068${person.name}\u2069`

  const answer = useMutation({
    mutationFn: (reason?: string) => reviewTopup(client, { id: topup.id, approve: reason === undefined, reason }),
    async onSuccess(_, reason) {
      toast.success(reason === undefined ? t('admin.money.approved', { amount, name }) : t('admin.money.rejected'))
      const { queryKey } = adminTopupsQuery(client)
      const waiting = queryClient.getQueryData(queryKey) ?? []
      const index = waiting.findIndex(({ id }) => id === topup.id)
      const others = waiting.filter(({ id }) => id !== topup.id)
      queryClient.setQueryData(queryKey, others)
      // The admin may have gone on already, and then nothing may move them.
      if (router.matchRoute({ to: '/admin/money/topups/$topupId', params: { topupId: topup.id } })) {
        const next = isWide ? (others[Math.max(index, 0)] ?? others[0]) : undefined
        await (next
          ? navigate({ to: '/admin/money/topups/$topupId', params: { topupId: next.id }, replace: true })
          : navigate({ to: '/admin/money/topups', replace: true }))
      }
    },
    onError(error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      toast.error(t(`errors.${code}`))
      // Everything else is an answer, so there is nothing left to ask.
      if (code !== 'network') setAsking(null)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_MONEY_KEY })
      void queryClient.invalidateQueries({ queryKey: WALLET_KEY })
    },
  })

  const call = person.phone && <CallLink phone={person.phone} label={t('admin.orders.callFor', { name: person.name })} />
  const isWaiting = topup.status === 'pending'
  return (
    <Detail
      title={<bdi>{person.name}</bdi>}
      badge={<OwnerBadge role={person.role} />}
      action={call}
      footer={
        isWaiting && (
          <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
            <Button type="button" className="flex-1" onClick={() => setAsking('approve')}>
              {t('admin.money.approve', { amount })}
            </Button>
            <Button type="button" variant="outline" className="flex-1 text-danger" onClick={() => setAsking('reject')}>
              {t('admin.money.reject')}
            </Button>
          </div>
        )
      }
      onClose={onClose}
    >
      {!isWaiting && <Notice tone="info">{t('errors.topup_changed')}</Notice>}
      <div className="flex shrink-0 flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-5">
        <PrivatePhoto path={topup.receiptPath} label={t('wallet.receipt')} openLabel={t('admin.money.openReceipt')} className="h-62 object-contain" />
        <Facts
          facts={[
            [t('admin.money.written'), <span key="amount" className="text-title font-extrabold">{amount}</span>],
            [t('admin.money.method'), t(`wallet.method.${topup.method}`)],
            [t('admin.money.sentAt'), formatDateTime(topup.at, locale)],
            [t('admin.money.balanceNow'), balance !== undefined ? formatPrice(balance, locale) : isBalanceMissing && t('common.loadFailed')],
          ]}
        />
      </div>
      <LastTopups topup={topup} />
      {!isWide && <div className="flex">{call}</div>}
      <ConfirmSheet
        open={asking === 'approve'}
        onOpenChange={() => setAsking(null)}
        title={t('admin.money.approveTitle')}
        hint={t('admin.money.approveBody', { amount, name })}
        confirmLabel={t('admin.money.approveConfirm')}
        cancelLabel={t('common.back')}
        pending={answer.isPending}
        onConfirm={() => answer.mutate(undefined)}
      />
      {asking === 'reject' && (
        <ReasonSheet
          title={t('admin.money.rejectTitle')}
          confirmLabel={t('admin.money.rejectConfirm')}
          reasons={REASONS.map((reason) => t(`admin.money.reasons.${reason}`))}
          pending={answer.isPending}
          onAnswer={(reason) => answer.mutate(reason)}
          onClose={() => setAsking(null)}
        />
      )}
    </Detail>
  )
}

/** The transfer that is open in the list: the photo beside what the partner wrote. */
export function TopupReview({ id }: { id: string }) {
  const navigate = useNavigate()
  const { data, error, isFetching, refetch } = useQuery(adminTopupQuery(useSupabase(), id))
  const close = () => void navigate({ to: '/admin/money/topups' })
  if (data) return <Review topup={data} onClose={close} />
  return (
    <Detail onClose={close}>
      {error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />}
    </Detail>
  )
}
