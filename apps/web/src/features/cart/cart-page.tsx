import { storeQuery } from '@laffa/api'
import type { Cart } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Loading } from '@laffa/web-core/components/loading'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { cartStoreName } from '../../lib/names'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { CartLines } from './cart-lines'
import { CartNotices } from './cart-notices'
import { useCart } from './cart-store'
import { CartSummary } from './cart-summary'
import { useCartQuote } from './use-cart-quote'

export function CartPage() {
  const { t } = useTranslation()
  const { cart, isReady } = useCart()
  if (cart) return <FullCart cart={cart} />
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

function FullCart({ cart }: { cart: NonNullable<Cart> }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const state = useCartQuote()
  const { data: store } = useQuery(storeQuery(usePublicClient(), cart.storeId))
  return (
    <ShopShell
      header={<TitleBar hasBack title={t('cart.title')} />}
      hasNav={false}
      hasCart={false}
      className="grid grid-cols-1 content-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-6"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <CartNotices
          storeName={cartStoreName(locale, cart)}
          centerId={cart.centerId}
          store={store}
          quote={state.quote}
          problems={cart.lines.flatMap((line) => {
            const { problem } = state.lineOf(line)
            return problem ? [{ line, problem }] : []
          })}
        />
        <CartLines cart={cart} lineOf={state.lineOf} store={store} />
      </div>
      <section aria-labelledby={titleId} className="rounded-2xl bg-card p-4 shadow-sm lg:sticky lg:top-6">
        <h2 id={titleId} className="mb-1 text-title font-extrabold">
          {t('cart.summary')}
        </h2>
        <CartSummary state={state} centerId={cart.centerId} />
      </section>
    </ShopShell>
  )
}
