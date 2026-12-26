import { cartCount } from '@laffa/shared'
import { ConfirmDialog } from '@laffa/ui/components/confirm-dialog'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useNavigate } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cartStoreName } from '../../lib/names'
import { cartActions, useCart, useWaitingItem } from './cart-store'

/** A cart holds one store. Nobody loses theirs without a question. */
export function OtherStoreDialog() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { cart } = useCart()
  const waiting = useWaitingItem()
  const navigate = useNavigate()
  return (
    <ConfirmDialog
      open={waiting !== null}
      onOpenChange={(open) => !open && cartActions.keepCart()}
      icon={ShoppingBag}
      title={t('cart.otherTitle')}
      confirmLabel={t('cart.otherYes')}
      onConfirm={() => {
        // Somebody who adds one item goes on in the menu.
        if (cartActions.startOver().isOrder) void navigate({ to: '/cart' })
      }}
      cancelLabel={t('cart.otherNo')}
    >
      {t('cart.otherBody', { count: cartCount(cart), store: cart && cartStoreName(locale, cart) })}
    </ConfirmDialog>
  )
}
