import { cartCents, cartCount, formatPrice } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useCart } from './cart-store'
import { useCartQuote } from './use-cart-quote'

/** Floats at the bottom of a phone while there is something in the cart. A wide screen has the cart at its side or in the header. */
export function CartBar() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { cart } = useCart()
  const quote = useCartQuote()
  if (!cart) return null
  const cents = quote.data && !quote.isPlaceholderData ? quote.data.itemsTotalCents : cartCents(cart)
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-120 px-4 pb-3 lg:hidden">
      <Link
        to="/cart"
        className="flex h-14 items-center gap-3 rounded-full bg-primary ps-2 pe-5 font-extrabold text-white shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20">
          <ShoppingBag aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1 truncate">{t('cart.bar', { count: cartCount(cart) })}</span>
        <span>{formatPrice(cents, locale)}</span>
      </Link>
    </div>
  )
}
