import { extendSubscription, type Subscription, SUBSCRIPTIONS_KEY } from '@laffa/api'
import { AppError, cairoDayStart, cairoLastDayOf, extendSchema, formatShortDay, monthsAfter } from '@laffa/shared'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { useChange } from '../../dashboard/use-change'

/** Gives a craftsman more time. No money moves. Render it only while it is open. */
export function ExtendSheet({ subscription: { id, status, endsAt }, onClose }: { subscription: Subscription; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const client = useSupabase()
  // A month more than they have, or from today for one that has stopped.
  const [lastDay, setLastDay] = useState(() => cairoLastDayOf(monthsAfter(status === 'expired' ? new Date(now).toISOString() : endsAt, 1)))
  const [error, setError] = useState<string | null>(null)
  const parsed = extendSchema.safeParse({ lastDay })
  const dayText = (day: string) => formatShortDay(cairoDayStart(day), now, locale)

  const extend = useChange(SUBSCRIPTIONS_KEY, ({ until }: { until: string; day: string }) => extendSubscription(client, id, until), {
    quiet: true,
    onDone({ day }) {
      toast.success(t('admin.subscriptions.extended', { date: dayText(day) }))
      onClose()
    },
    onFail(failure) {
      const code = failure instanceof AppError ? failure.code : 'unknown'
      setError(t(`errors.${code}`))
    },
  })
  return (
    <ConfirmSheet
      open
      onOpenChange={onClose}
      title={t('admin.subscriptions.extendTitle')}
      hint={t('admin.subscriptions.extendBody')}
      confirmLabel={parsed.success ? t('admin.subscriptions.extendConfirm', { date: dayText(lastDay) }) : t('admin.subscriptions.extend')}
      cancelLabel={t('common.back')}
      pending={extend.isPending}
      onConfirm={() => (parsed.success ? extend.mutate({ until: parsed.data.until, day: lastDay }) : setError(t('errors.date_invalid')))}
    >
      <Field label={t('admin.subscriptions.lastDay')} error={error ?? undefined}>
        <Input
          type="date"
          dir="ltr"
          value={lastDay}
          onChange={(event) => {
            setLastDay(event.target.value)
            setError(null)
          }}
        />
      </Field>
    </ConfirmSheet>
  )
}
