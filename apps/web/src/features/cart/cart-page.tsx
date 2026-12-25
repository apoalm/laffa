import { storeQuery } from '@laffa/api'
import type { Cart, Quote } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlace } from '../place/use-place'
import { ZoneSheet } from '../place/zone-sheet'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { CartLines } from './cart-lines'
import { CartNotices, type Problem } from './cart-notices'
import { useCart } from './cart-store'
import { SummaryRows } from './summary-rows'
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

/** The area is chosen here too, because there is no price for the delivery without one. */
function PickZone({ centerId }: { centerId: number }) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const { center } = usePlace()
  // The areas of another town are of no use.
  if (center?.id !== centerId) return '—'
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="-my-3 flex h-11 cursor-pointer items-center rounded-lg font-extrabold text-orange-600 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {t('place.pickZone')}
      </button>
      <ZoneSheet open={isOpen} onOpenChange={setIsOpen} />
    </>
  )
}

/** The problems of the lines by their keys. An answer about the cart as it was a moment ago has its lines in other places. */
function findProblems(cart: NonNullable<Cart>, quote: Quote | undefined, isOld: boolean) {
  const problems = new Map<string, Problem>()
  cart.lines.forEach((line, index) => {
    const priced = isOld ? quote?.lines.find(({ productId, pieces, grams }) => productId === line.productId && (pieces ?? grams) === (line.pieces ?? line.grams)) : quote?.lines[index]
    if (priced?.problem) problems.set(line.key, priced.problem)
  })
  return problems
}

function FullCart({ cart }: { cart: NonNullable<Cart> }) {
  const { t } = useTranslation()
  const titleId = useId()
  const quote = useCartQuote()
  const { data: store } = useQuery(storeQuery(usePublicClient(), cart.storeId))
  const isOld = quote.isPlaceholderData
  const problems = findProblems(cart, quote.data, isOld)
  return (
    <ShopShell
      header={<TitleBar hasBack title={t('cart.title')} />}
      hasNav={false}
      hasCart={false}
      className="grid content-start gap-4 lg:grid-cols-[1fr_24rem] lg:items-start lg:gap-6"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <CartNotices
          storeName={cart.storeName}
          centerId={cart.centerId}
          store={store}
          quote={quote.data}
          problems={cart.lines.flatMap((line) => {
            const problem = problems.get(line.key)
            return problem ? [{ line, problem }] : []
          })}
        />
        <CartLines
          storeId={cart.storeId}
          storeName={cart.storeName}
          store={store}
          lines={cart.lines}
          priced={isOld || !quote.data ? [] : quote.data.lines}
          problems={problems}
        />
      </div>
      <section aria-labelledby={titleId} className="rounded-2xl bg-card p-4 shadow-sm lg:sticky lg:top-6">
        <h2 id={titleId} className="mb-1 text-title font-extrabold">
          {t('cart.summary')}
        </h2>
        {quote.data ? (
          <SummaryRows quote={quote.data} isOld={isOld} pickZone={<PickZone centerId={cart.centerId} />} />
        ) : quote.isError ? (
          <LoadFailed error={quote.error} isRetrying={quote.isFetching} onRetry={() => void quote.refetch()} />
        ) : (
          <Loading rows={2} />
        )}
      </section>
    </ShopShell>
  )
}
