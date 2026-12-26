import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Loading } from '@laffa/web-core/components/loading'
import { Link } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCustomer } from '../account/use-customer'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useCart } from './cart-store'
import { Checkout } from './checkout'
import { OrderSent } from './order-sent'

function CartOf() {
  const { t } = useTranslation()
  const { cart, isReady } = useCart()
  // The cart is empty by then.
  const [orderId, setOrderId] = useState<string | null>(null)
  if (orderId) return <OrderSent orderId={orderId} />
  if (cart) return <Checkout cart={cart} onSent={setOrderId} />
  return (
    <ShopShell header={<TitleBar hasBack title={t('cart.title')} />} className="flex flex-col justify-center">
      {isReady ? (
        <EmptyState
          icon={ShoppingBag}
          title={t('cart.emptyTitle')}
          description={t('cart.emptyBody')}
          action={
            <Button asChild>
              <Link to="/">{t('cart.browse')}</Link>
            </Button>
          }
        />
      ) : (
        <Loading />
      )}
    </ShopShell>
  )
}

/** The cart belongs to the device, but what somebody types around it does not: the next one starts anew. */
export function CartPage() {
  const { customer, isUnknown } = useCustomer()
  const userId = customer?.id ?? null
  const [owner, setOwner] = useState(userId)
  // Somebody whose account does not load for a moment is still the same person.
  if (!isUnknown && owner !== userId) setOwner(userId)
  return <CartOf key={owner} />
}
