import type { StoreProduct, StoreSummary } from '@laffa/api'
import { amountOf, type CartLine, type CartStore, lineKey } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { ownName } from '../../lib/names'
import { priceOf } from '../store/item-price'
import { cartActions, currentCart } from './cart-store'

export type ChosenOption = { id: string; name: string; nameEn: string | null; priceCents: number }

type Product = Pick<StoreProduct, 'id' | 'categoryId' | 'name' | 'nameEn' | 'priceCents' | 'unit'>

/** A line of the cart as the screen shows it. The database works its own prices out. */
export function toLine(
  product: Product,
  offers: StoreSummary['offers'],
  now: number,
  { options, amount }: { options: readonly ChosenOption[]; amount: number },
): CartLine {
  const { cents, beforeCents } = priceOf(product, offers, now)
  const extras = options.reduce((sum, option) => sum + option.priceCents, 0)
  const optionIds = options.map(({ id }) => id)
  return {
    key: lineKey(product.id, optionIds),
    productId: product.id,
    optionIds,
    ...(product.unit === 'kg' ? { grams: amount } : { pieces: amount }),
    name: product.name,
    nameEn: product.nameEn,
    optionNames: options.map(({ name, nameEn }) => ({ name, nameEn })),
    // The offer is on the item, and extras keep their price.
    unitCents: cents + extras,
    beforeCents: beforeCents === null ? null : beforeCents + extras,
  }
}

function amountIn(key: string) {
  const line = currentCart()?.lines.find((one) => one.key === key)
  return line ? amountOf(line) : 0
}

/** Puts a line in the cart and says so, with a way back. */
export function useAddToCart() {
  const { t } = useTranslation()
  const locale = useLocale()
  return (store: CartStore, line: CartLine) => {
    const before = amountIn(line.key)
    const result = cartActions.add(store, line)
    if (result === 'full') toast.error(t('cart.full'))
    if (result === 'added') {
      // Less than was asked for, at the limit of a line.
      const added = amountIn(line.key) - before
      toast.success(t('item.added', { name: ownName(locale, line) }), {
        action: { label: t('item.undo'), onClick: () => cartActions.takeBack(line.key, added) },
      })
    }
    return result
  }
}
