import type { DriverOrder } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { ChoiceList } from '@laffa/ui/components/choice-list'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Notice } from '@laffa/ui/components/notice'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const FAILURES = ['refused', 'absent', 'no_answer'] as const
export type Failure = (typeof FAILURES)[number]

type FailSheetProps = {
  order: Pick<DriverOrder, 'isReturnable' | 'payCents'>
  pending: boolean
  onAnswer(failure: Failure): void
  onClose(): void
}

/** Asks why the customer did not take the items, and says who pays the driver back. Render it only while it is open. */
export function FailSheet({ order, pending, onAnswer, onClose }: FailSheetProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  // Nothing is chosen for them: it counts against the customer.
  const [failure, setFailure] = useState<Failure | null>(null)
  const [isMissing, setIsMissing] = useState(false)
  const amount = formatPrice(order.payCents, locale)
  return (
    <ConfirmSheet
      open
      onOpenChange={onClose}
      title={t('driver.orders.failTitle')}
      hint={t('driver.orders.failBody')}
      confirmLabel={t('driver.orders.failConfirm')}
      cancelLabel={t('common.back')}
      danger
      pending={pending}
      error={isMissing ? t('errors.failure_required') : undefined}
      onConfirm={() => (failure ? onAnswer(failure) : setIsMissing(true))}
    >
      <ChoiceList<Failure>
        label={t('driver.orders.failTitle')}
        value={failure}
        onChange={(next) => {
          setFailure(next)
          setIsMissing(false)
        }}
        options={FAILURES.map((value) => ({ value, label: t(`merchant.orders.failure.${value}`) }))}
      />
      <Notice tone="info">{t(order.isReturnable ? 'driver.orders.failReturns' : 'driver.orders.failKept', { amount })}</Notice>
    </ConfirmSheet>
  )
}
