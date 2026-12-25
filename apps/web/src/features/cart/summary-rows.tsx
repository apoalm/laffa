import { formatPrice, nameIn, type Quote } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlace } from '../place/use-place'

function Row({ label, isDiscount, children }: { label: string; isDiscount?: boolean; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-2 text-small">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('text-end font-extrabold', isDiscount && 'text-success')}>{children}</dd>
    </div>
  )
}

/** The numbers of the database, and never our own. Pale while new ones are on their way. */
export function SummaryRows({ quote, isOld, pickZone }: { quote: Quote; isOld: boolean; /** In the place of a delivery fee nobody knows yet. */ pickZone: ReactNode }) {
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
        <Row label={t('cart.delivery')}>{pickZone}</Row>
      ) : (
        <>
          <Row label={zone ? t('cart.deliveryTo', { zone: nameIn(locale, zone) }) : t('cart.delivery')}>{price(quote.deliveryFeeCents)}</Row>
          <div className="flex justify-between gap-3 pt-3 text-title font-extrabold">
            <dt>{t('cart.total')}</dt>
            <dd>{price(quote.totalCents)}</dd>
          </div>
        </>
      )}
    </dl>
  )
}
