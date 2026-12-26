import { useTranslation } from 'react-i18next'

import { ReasonSheet } from '../../orders/reason-sheet'

const REASONS = ['soldOut', 'busy', 'closing'] as const

/** Asks for the reason, which the customer will read. Render it only while it is open. */
export function RejectSheet(props: { pending: boolean; onAnswer(reason: string): void; onClose(): void }) {
  const { t } = useTranslation()
  return (
    <ReasonSheet
      title={t('merchant.orders.rejectTitle')}
      hint={t('merchant.orders.rejectHint')}
      confirmLabel={t('merchant.orders.rejectConfirm')}
      reasons={REASONS.map((reason) => t(`merchant.orders.reasons.${reason}`))}
      {...props}
    />
  )
}
