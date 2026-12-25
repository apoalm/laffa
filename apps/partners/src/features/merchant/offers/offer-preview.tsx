import type { ProductSummary } from '@laffa/api'
import { discountedCents, formatPrice, parseCount, parsePrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { discountText } from '../../offers/offer-text'
import { ItemThumb, Price } from '../items/item-parts'

export type OfferDraft = {
  target: 'product' | 'category' | 'store' | 'order'
  productId?: string
  categoryId?: string
  /** As it is typed. */
  isPercent: boolean
  percent: string
  amount: string
  minOrder: string
}

const Box = ({ title, children }: { title: string; children: ReactNode }) => (
  <div data-testid="offer-preview" className="flex flex-col gap-2 rounded-xl bg-sand-100 p-3">
    <p className="text-hint text-muted-foreground">{title}</p>
    {children}
  </div>
)

/** What customers will see, worked out from what is typed so far. It shows nothing until that is enough. */
export function OfferPreview({ draft, products }: { draft: OfferDraft; products: readonly ProductSummary[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const percent = draft.isPercent ? parseCount(draft.percent) : null
  const amount = draft.isPercent ? null : parsePrice(draft.amount)
  if (draft.isPercent ? !percent || percent > 99 : !amount) return null
  const value = discountText(locale, { percent, amount_cents: amount })

  if (draft.target === 'order') {
    const minimum = parsePrice(draft.minOrder)
    if (!minimum) return null
    // A cart that is nearly there.
    const left = Math.max(100, Math.round((minimum * 0.15) / 100) * 100)
    return (
      <Box title={t('merchant.offers.previewCart')}>
        <p className="font-extrabold">{t('merchant.offers.previewCartLine', { left: formatPrice(left, locale), discount: value })}</p>
      </Box>
    )
  }

  const concerned = products.filter(
    (product) =>
      draft.target === 'store' ||
      (draft.target === 'product' ? product.id === draft.productId : product.categoryId === draft.categoryId),
  )
  const product = concerned.find((one) => one.isAvailable) ?? concerned[0]
  if (!product || (amount !== null && amount >= product.priceCents)) return null
  const cents = discountedCents(product.priceCents, { discount_type: draft.isPercent ? 'percent' : 'amount', percent, amount_cents: amount })
  return (
    <Box title={t('merchant.offers.preview')}>
      <div className="flex items-center gap-3 rounded-xl bg-card p-3 shadow-sm">
        <ItemThumb imagePath={product.imagePath} className="size-16" />
        <div className="min-w-0">
          <p className="font-extrabold wrap-anywhere">
            <bdi>{product.name}</bdi>
          </p>
          <p className="flex flex-wrap items-center gap-2 text-small">
            <Price cents={product.priceCents} unit={product.unit} offerCents={cents} />
            <Badge variant="soldout">{t('merchant.offers.off', { value })}</Badge>
          </p>
        </div>
      </div>
      <p className="text-hint text-muted-foreground">{t('merchant.offers.youPay', { amount: formatPrice(cents, locale) })}</p>
    </Box>
  )
}
