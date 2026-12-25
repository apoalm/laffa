import type { ShopOffer, StoreProduct } from '@laffa/api'
import { bestOffer, formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

type Priced = Pick<StoreProduct, 'id' | 'categoryId' | 'priceCents' | 'unit'>

/** What an item costs now, and before its offer. */
export function priceOf(product: Priced, offers: readonly ShopOffer[], now: number) {
  const best = bestOffer({ id: product.id, category_id: product.categoryId, price_cents: product.priceCents }, offers, now)
  return { cents: best?.cents ?? product.priceCents, beforeCents: best ? product.priceCents : null, offer: best?.offer ?? null }
}

/** The old price beside the new one, for eyes and for screen readers. */
export function WasPrice({ cents }: { cents: number }) {
  const { t } = useTranslation()
  const price = formatPrice(cents, useLocale())
  return (
    <s className="text-small font-normal text-muted-foreground">
      <span className="sr-only">{t('item.wasPrice', { price })}</span>
      <span aria-hidden>{price}</span>
    </s>
  )
}

export function ItemPrice({ product, offers, now, dim }: { product: Priced; offers: readonly ShopOffer[]; now: number; dim?: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { cents, beforeCents, offer } = priceOf(product, offers, now)
  return (
    <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', dim && 'text-muted-foreground')}>
      <span className={cn('font-extrabold', beforeCents !== null && !dim && 'text-success')}>{formatPrice(cents, locale)}</span>
      {product.unit === 'kg' && <span className="text-small text-muted-foreground">{t('item.perKilo')}</span>}
      {beforeCents !== null && <WasPrice cents={beforeCents} />}
      {offer && (
        <Badge variant="soldout">
          {offer.percent === null ? t('item.offAmount', { price: formatPrice(offer.amount_cents ?? 0, locale) }) : t('item.off', { percent: offer.percent })}
        </Badge>
      )}
    </span>
  )
}
