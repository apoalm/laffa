import { AppError, formatPrice, nameIn, type Quote } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { Loading } from '@laffa/web-core/components/loading'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlace } from '../place/use-place'
import { ZoneSheet } from '../place/zone-sheet'
import { cartActions } from './cart-store'
import type { CartQuote } from './use-cart-quote'

function Row({ label, isDiscount, action, children }: { label: string; isDiscount?: boolean; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2 text-small">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('order-1 ms-auto text-end font-extrabold', isDiscount && 'text-success')}>{children}</dd>
      {action && <dd>{action}</dd>}
    </div>
  )
}

const LINK = 'flex h-11 cursor-pointer items-center rounded-lg font-extrabold text-orange-600 focus-visible:outline-2 focus-visible:outline-ring'

/** The area is chosen here too: a phone has no other place for it on this page, and without one the delivery has no price. */
function PickZone({ centerId, isChange }: { centerId: number; isChange?: boolean }) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const { center, towns } = usePlace()
  if (!center && towns.isError) {
    return (
      <button type="button" onClick={() => void towns.refetch()} className={cn(LINK, '-my-3')}>
        {t('common.retry')}
      </button>
    )
  }
  // The areas of another town are of no use.
  if (center?.id !== centerId) return '—'
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setIsOpen(true)} className={cn(LINK, '-my-3')}>
        {t(isChange ? 'place.change' : 'place.pickZone')}
      </button>
      <ZoneSheet open={isOpen} onOpenChange={setIsOpen} />
    </>
  )
}

/** The numbers of the database, and never our own. Pale while they are old. */
function Rows({ quote, isOld, centerId }: { quote: Quote; isOld: boolean; centerId: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { zone } = usePlace()
  const price = (cents: number) => formatPrice(cents, locale)
  const minus = (cents: number) => `− ${price(cents)}`
  return (
    <dl aria-busy={isOld || undefined} className={cn('divide-y divide-sand-200', isOld && 'opacity-50')}>
      <Row label={t('cart.items')}>{price(quote.itemsOriginalCents)}</Row>
      {quote.itemsDiscountCents > 0 && (
        <Row label={t('cart.itemDiscounts')} isDiscount>
          {minus(quote.itemsDiscountCents)}
        </Row>
      )}
      {quote.orderDiscountCents > 0 && (
        <Row label={t('cart.orderDiscount')} isDiscount>
          {minus(quote.orderDiscountCents)}
        </Row>
      )}
      {quote.deliveryFeeCents === null ? (
        <Row label={t('cart.delivery')}>
          <PickZone centerId={centerId} />
        </Row>
      ) : (
        <>
          <Row label={zone ? t('cart.deliveryTo', { zone: nameIn(locale, zone) }) : t('cart.delivery')} action={<PickZone centerId={centerId} isChange />}>
            {price(quote.deliveryFeeCents)}
          </Row>
          <div className="flex justify-between gap-3 pt-3 text-title font-extrabold">
            <dt>{t('cart.total')}</dt>
            <dd>{price(quote.totalCents)}</dd>
          </div>
        </>
      )}
    </dl>
  )
}

/** What the cart costs, or why nobody can say. */
export function CartSummary({ state, centerId }: { state: CartQuote; centerId: number }) {
  const { t } = useTranslation()
  const { quote, isOld, isGone, failure } = state
  if (!quote && !failure) return <Loading rows={2} />
  return (
    <>
      {failure && (
        <div role="alert" className="my-2 flex flex-col items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-small text-red-700">
          <p>{t(`errors.${failure.error instanceof AppError ? failure.error.code : 'unknown'}`)}</p>
          {isGone ? (
            <Button type="button" variant="outline" onClick={cartActions.clear}>
              {t('cart.clear')}
            </Button>
          ) : (
            <Button type="button" variant="outline" loading={failure.isRetrying} onClick={failure.onRetry}>
              {t('common.retry')}
            </Button>
          )}
        </div>
      )}
      {quote && <Rows quote={quote} isOld={isOld} centerId={centerId} />}
    </>
  )
}
