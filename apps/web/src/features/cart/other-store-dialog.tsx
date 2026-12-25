import { cartCount } from '@laffa/shared'
import { ConfirmDialog } from '@laffa/ui/components/confirm-dialog'
import { ShoppingBag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cartActions, useCart, useWaitingItem } from './cart-store'

/** A cart holds one store. Nobody loses theirs without a question. */
export function OtherStoreDialog() {
  const { t } = useTranslation()
  const { cart } = useCart()
  const waiting = useWaitingItem()
  return (
    <ConfirmDialog
      open={waiting !== null}
      onOpenChange={(open) => !open && cartActions.keepCart()}
      icon={ShoppingBag}
      title={t('cart.otherTitle')}
      confirmLabel={t('cart.otherYes')}
      onConfirm={cartActions.startOver}
      cancelLabel={t('cart.otherNo')}
    >
      {t('cart.otherBody', { count: cartCount(cart), store: cart?.storeName })}
    </ConfirmDialog>
  )
}
