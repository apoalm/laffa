import { statusOf, type StorePage } from '@laffa/api'
import { formatPrice, opensText } from '@laffa/shared'
import { ConfirmDialog } from '@laffa/ui/components/confirm-dialog'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Moon, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { NewOrder, PriceChange } from './use-place-order'

type PriceDialogProps = { change: PriceChange | null; onConfirm(order: NewOrder): void; onClose(): void }

/** Customers pay cash, so nobody orders at a price they did not see. */
export function PriceDialog({ change, onConfirm, onClose }: PriceDialogProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (!change) return null
  const now = formatPrice(change.nowCents, locale)
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      icon={RefreshCw}
      title={t('cart.priceTitle')}
      confirmLabel={t('cart.priceYes', { price: now })}
      onConfirm={() => onConfirm({ ...change.order, totalCents: change.nowCents, cartCents: change.nowCartCents })}
      cancelLabel={t('cart.priceNo')}
    >
      {t(change.isOfLaffa ? 'cart.priceBodyLaffa' : 'cart.priceBody', { now, before: formatPrice(change.order.totalCents, locale) })}
    </ConfirmDialog>
  )
}

/** `store` as it was read after the refusal. */
export function ClosedDialog({ open, storeName, store, onClose }: { open: boolean; storeName: string; store: StorePage | null | undefined; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (!open) return null
  const now = Date.now()
  const time = store && opensText(t, statusOf(store, now), now, locale)
  return (
    <ConfirmDialog open onOpenChange={(next) => !next && onClose()} icon={Moon} tone="navy" title={t('cart.closedTitle')} confirmLabel={t('cart.ok')} onConfirm={onClose}>
      {time ? t('cart.closedBody', { store: storeName, time }) : t('cart.closedBodyNoTime', { store: storeName })}
    </ConfirmDialog>
  )
}
