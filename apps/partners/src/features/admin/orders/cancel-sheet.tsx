import type { AdminOrder } from '@laffa/api'
import { useTranslation } from 'react-i18next'

import { ReasonSheet } from '../../orders/reason-sheet'

const REASONS = ['noDriver', 'noAnswer', 'customer'] as const

type CancelSheetProps = { order: Pick<AdminOrder, 'status' | 'isStoreSuspended'>; pending: boolean; onAnswer(reason: string): void; onClose(): void }

/** Asks for the reason, which the store will read. Render it only while it is open. */
export function CancelSheet({ order, ...props }: CancelSheetProps) {
  const { t } = useTranslation()
  const reasons = REASONS.map((reason) => t(`admin.orders.reasons.${reason}`))
  const suspended = t('admin.orders.storeSuspended')
  // A store that has not answered is why nobody could have taken it.
  const likeliest = t(order.status === 'pending' ? 'admin.orders.reasons.noAnswer' : 'admin.orders.reasons.noDriver')
  return (
    <ReasonSheet
      title={t('admin.orders.cancelTitle')}
      hint={t('admin.orders.cancelBody')}
      confirmLabel={t('admin.orders.cancel')}
      reasons={order.isStoreSuspended ? [suspended, ...reasons] : reasons}
      first={order.isStoreSuspended ? suspended : likeliest}
      {...props}
    />
  )
}
