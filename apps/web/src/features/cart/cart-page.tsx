import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Loading } from '@laffa/web-core/components/loading'
import { Link } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useCart } from './cart-store'
import { Checkout } from './checkout'
import { OrderSent } from './order-sent'

export function CartPage() {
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
