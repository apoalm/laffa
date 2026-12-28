import { AppError, formatNumber, formatPrice, type Quote } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { Loading } from '@laffa/web-core/components/loading'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cartActions } from './cart-store'
import type { CartQuote } from './use-cart-quote'

/** One of the numbers that make a price. */
export function SumRow({ label, isDiscount, action, children }: { label: string; isDiscount?: boolean; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2 text-small">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('order-1 ms-auto text-end font-extrabold', isDiscount && 'text-success')}>{children}</dd>
      {action && <dd>{action}</dd>}
    </div>
  )
}

/** What Laffa pays, and the store never hears of. */
export function LaffaDiscountRow({ couponCents, walletCents }: { couponCents: number; walletCents: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (couponCents + walletCents === 0) return null
  const kind = walletCents === 0 ? 'coupon' : couponCents === 0 ? 'wallet' : 'both'
  const amount = (cents: number) => formatNumber(cents / 100, locale)
  return (
    <SumRow label={t(`cart.laffaDiscount.${kind}`, { coupon: amount(couponCents), wallet: amount(walletCents) })} isDiscount>
      {`− ${formatPrice(couponCents + walletCents, locale)}`}
    </SumRow>
  )
}

export function TotalRow({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="flex justify-between gap-3 pt-3 text-title font-extrabold">
      <dt>{t('cart.total')}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** Also for a price that is not of the cart. */
export type Summed = Pick<CartQuote, 'quote' | 'laffa' | 'dueCents' | 'isOld' | 'isGone' | 'failure'>

/** The numbers of the database, and never our own. Pale while they are old. */
function Rows({ state, quote, zone, pickZone }: { state: Summed; quote: Quote; zone: string | null; pickZone?: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { laffa, dueCents, isOld } = state
  const price = (cents: number) => formatPrice(cents, locale)
  const minus = (cents: number) => `− ${price(cents)}`
  return (
    <dl aria-busy={isOld || undefined} className={cn('divide-y divide-sand-200', isOld && 'opacity-50')}>
      <SumRow label={t('cart.items')}>{price(quote.itemsOriginalCents)}</SumRow>
      {quote.itemsDiscountCents > 0 && (
        <SumRow label={t('cart.itemDiscounts')} isDiscount>
          {minus(quote.itemsDiscountCents)}
        </SumRow>
      )}
      {quote.orderDiscountCents > 0 && (
        <SumRow label={t('cart.orderDiscount')} isDiscount>
          {minus(quote.orderDiscountCents)}
        </SumRow>
      )}
      {quote.deliveryFeeCents === null ? (
        <SumRow label={t('cart.delivery')}>{pickZone ?? '—'}</SumRow>
      ) : (
        <SumRow label={zone ? t('cart.deliveryTo', { zone }) : t('cart.delivery')} action={pickZone}>
          {price(quote.deliveryFeeCents)}
        </SumRow>
      )}
      {laffa && <LaffaDiscountRow couponCents={laffa.coupon?.discountCents ?? 0} walletCents={laffa.walletCents} />}
      {quote.deliveryFeeCents !== null && <TotalRow>{price(dueCents)}</TotalRow>}
    </dl>
  )
}

/** What the cart costs, or why nobody can say. `pickZone` is for a page without an address. */
export function CartSummary({ state, zone, pickZone }: { state: Summed; zone: string | null; pickZone?: ReactNode }) {
  const { t } = useTranslation()
  const { quote, isGone, failure } = state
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
      {quote && <Rows state={state} quote={quote} zone={zone} pickZone={pickZone} />}
    </>
  )
}
