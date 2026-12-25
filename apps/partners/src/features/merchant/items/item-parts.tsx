import type { Offer, ProductSummary } from '@laffa/api'
import { bestOffer, formatNumber, formatPrice } from '@laffa/shared'
import { BrandIcon } from '@laffa/ui/components/brand-icon'
import { brandColors } from '@laffa/ui/lib/brand-colors'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { imageUrl } from '../../../env'
import { useMyStore } from '../shell/my-store'

/** The photo of an item. Without one it is the icon of the section. */
export function ItemThumb({ imagePath, isDim, className }: { imagePath: string | null; isDim?: boolean; className?: string }) {
  const { section } = useMyStore()
  const colors = brandColors[section?.color ?? 'navy']
  return (
    <span
      className={cn(
        'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl',
        isDim ? 'bg-sand-200 text-sand-600' : colors.cover,
        className,
      )}
    >
      {imagePath ? (
        <img src={imageUrl(imagePath)} alt="" loading="lazy" className={cn('size-full object-cover', isDim && 'opacity-45 grayscale')} />
      ) : (
        <BrandIcon name={section?.icon ?? 'store'} className="size-6" />
      )}
    </span>
  )
}

/** The offer that customers get on an item now, if any. */
export const offerOn = (product: Pick<ProductSummary, 'id' | 'categoryId' | 'priceCents'>, offers: readonly Offer[], now: number) =>
  bestOffer({ id: product.id, category_id: product.categoryId, price_cents: product.priceCents }, offers, now)

/** "20%" or "EGP 15". */
export function useDiscountText() {
  const locale = useLocale()
  return (offer: Pick<Offer, 'percent' | 'amount_cents'>) =>
    offer.percent === null ? formatPrice(offer.amount_cents ?? 0, locale) : `${formatNumber(offer.percent, locale)}%`
}

type PriceProps = { cents: number; unit: ProductSummary['unit']; /** After an offer. */ offerCents?: number }

export function Price({ cents, unit, offerCents }: PriceProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      {offerCents === undefined ? (
        <span>{formatPrice(cents, locale)}</span>
      ) : (
        <>
          <del className="text-muted-foreground">{formatPrice(cents, locale)}</del>{' '}
          <ins className="font-extrabold text-success no-underline">{formatPrice(offerCents, locale)}</ins>
        </>
      )}
      {unit === 'kg' && <span className="text-muted-foreground">{t('merchant.items.perKg')}</span>}
    </span>
  )
}
