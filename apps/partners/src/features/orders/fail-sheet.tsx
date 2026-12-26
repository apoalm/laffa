import { ChoiceList } from '@laffa/ui/components/choice-list'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

const FAILURES = ['refused', 'absent', 'no_answer'] as const
export type Failure = (typeof FAILURES)[number]

type FailSheetProps = {
  pending: boolean
  onAnswer(failure: Failure): void
  onClose(): void
  /** What it means for the one who answers. */
  children?: ReactNode
}

/** Asks why the customer did not take the items. Render it only while it is open. */
export function FailSheet({ pending, onAnswer, onClose, children }: FailSheetProps) {
  const { t } = useTranslation()
  // Nothing is chosen for them: it counts against the customer.
  const [failure, setFailure] = useState<Failure | null>(null)
  const [isMissing, setIsMissing] = useState(false)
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
      {children}
    </ConfirmSheet>
  )
}
