import { balanceQuery, CRAFTING_KEY, setSubscriptionRenewal, WALLET_KEY } from '@laffa/api'
import { AppError, formatDate, formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Switch } from '@laffa/ui/components/switch'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../lib/use-now'
import { useChange } from '../dashboard/use-change'
import { useCraftShift } from './shift/shift'
import { isRenewing, lastDayOf, useSubscriptionText } from './subscription-text'

/** How long the craftsman receives requests, and whether the next month is taken from the wallet. */
export function SubscriptionCard() {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const textOf = useSubscriptionText()
  const { userId, crafting } = useCraftShift()
  const { subscription } = crafting
  const { priceCents, renews } = subscription
  const { data: balance = 0 } = useQuery(balanceQuery(client, userId))
  const { name, look, text } = isRenewing(subscription, balance, now)
    ? ({ name: 'running', look: 'open', text: `${t('craftsman.subscription.renewing')}. ${t('craftsman.subscription.renewingHint')}` } as const)
    : textOf(subscription, now)
  const isStopped = name === 'stopped'
  const [asking, setAsking] = useState<'off' | 'pay' | null>(null)

  const readWallet = () => queryClient.invalidateQueries({ queryKey: WALLET_KEY })
  const change = useChange(
    CRAFTING_KEY,
    // A price goes along only if they were asked about it, since it is taken at once.
    ({ renews: next, seenPrice }: { renews: boolean; seenPrice?: number }) => setSubscriptionRenewal(client, next, seenPrice),
    { quiet: true, onDone: () => void readWallet() },
  )
  const send = (value: { renews: boolean; seenPrice?: number }) =>
    change.mutate(value, {
      onSuccess: () => setAsking(null),
      async onError(error) {
        const code = error instanceof AppError ? error.code : 'unknown'
        // The wallet has the price by now, which the page did not know. So this is the moment to ask.
        if (code === 'price_changed' && value.seenPrice === undefined) {
          await readWallet()
          return setAsking('pay')
        }
        toast.error(code === 'price_changed' ? t('craftsman.subscription.priceChanged') : t(`errors.${code}`))
        if (code !== 'network') setAsking(null)
      },
    })
  function press(next: boolean) {
    // A stopped one has nothing to lose, and without a price nothing ends.
    if (!next) return isStopped || priceCents === null ? send({ renews: false }) : setAsking('off')
    if (isStopped && priceCents !== null && balance >= priceCents) return setAsking('pay')
    send({ renews: true })
  }
  return (
    <section className="rounded-xl bg-card p-4 text-card-foreground shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-title font-extrabold">{t('craftsman.subscription.title')}</h2>
        <Badge variant={look}>{t(`craftsman.subscription.${name}`)}</Badge>
      </div>
      <p className="mt-1 text-small text-muted-foreground">{text}</p>
      {isStopped && renews && <p className="mt-1 text-small">{t('craftsman.subscription.stoppedHint')}</p>}
      <div className="mt-3 flex items-center gap-3 border-t border-sand-200 pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-option font-semibold">{t('craftsman.subscription.renewal')}</p>
          <p className="text-hint text-muted-foreground">{t(renews ? 'craftsman.subscription.renewalOn' : 'craftsman.subscription.renewalOff')}</p>
        </div>
        <Switch checked={renews} onCheckedChange={press} pending={change.isPending} label={t('craftsman.subscription.renewal')} />
      </div>
      <ConfirmSheet
        open={asking === 'off'}
        onOpenChange={() => setAsking(null)}
        title={t('craftsman.subscription.offTitle')}
        hint={t('craftsman.subscription.offBody', { date: formatDate(lastDayOf(subscription), locale) })}
        confirmLabel={t('craftsman.subscription.offConfirm')}
        cancelLabel={t('common.back')}
        pending={change.isPending}
        onConfirm={() => send({ renews: false })}
      />
      {priceCents !== null && (
        <ConfirmSheet
          open={asking === 'pay'}
          onOpenChange={() => setAsking(null)}
          title={t('craftsman.subscription.payTitle')}
          hint={t('craftsman.subscription.payBody', { price: formatPrice(priceCents, locale) })}
          confirmLabel={t('craftsman.subscription.payConfirm')}
          cancelLabel={t('common.back')}
          pending={change.isPending}
          onConfirm={() => send({ renews: true, seenPrice: priceCents })}
        />
      )}
    </section>
  )
}
