import type { StoreProduct, StoreSummary } from '@laffa/api'
import { amountOf, type CartLine, lineKey } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { ownName } from '../../lib/names'
import { priceOf } from '../store/item-price'
import { cartActions } from './cart-store'

export type ChosenOption = { id: string; name: string; priceCents: number }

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
    optionNames: options.map(({ name }) => name),
    // The offer is on the item, and extras keep their price.
    unitCents: cents + extras,
    beforeCents: beforeCents === null ? null : beforeCents + extras,
  }
}

/** Puts a line in the cart and says so, with a way back. */
export function useAddToCart() {
  const { t } = useTranslation()
  const locale = useLocale()
  return (store: { id: string; name: string; centerId: number }, line: CartLine) => {
    const result = cartActions.add(store, line)
    if (result === 'full') toast.error(t('cart.full'))
    if (result === 'added') {
      toast.success(t('item.added', { name: ownName(locale, line) }), {
        action: { label: t('item.undo'), onClick: () => cartActions.takeBack(line.key, amountOf(line)) },
      })
    }
    return result
  }
}
