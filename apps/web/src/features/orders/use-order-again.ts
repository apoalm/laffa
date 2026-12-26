import { type MyOrderItem, type MyOrderSummary, type StorePage, storeQuery } from '@laffa/api'
import { AppError, type CartLine, lineKey } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { cartActions } from '../cart/cart-store'
import { toLine } from '../cart/use-add-to-cart'

/** The database finds nothing under it, and the cart says so. */
const GONE = '00000000-0000-0000-0000-000000000000'

/** What was ordered, as a line of the cart with the price of today. quote_cart marks what cannot be ordered any more. */
function toCartLine(item: MyOrderItem, store: StorePage): CartLine {
  const options = item.options.map((option) => ({ ...option, id: option.id ?? GONE }))
  const product = store.categories.flatMap(({ products }) => products).find(({ id }) => id === item.productId)
  const isKnown = options.every(({ id }) => id !== GONE)
  if (product && isKnown && (product.unit === 'kg') === (item.grams !== null)) {
    return toLine(product, store.offers, Date.now(), { options, amount: item.grams ?? item.pieces ?? 1 })
  }
  const productId = item.productId ?? GONE
  const optionIds = options.map(({ id }) => id)
  return {
    // Two things that are gone are not the same thing.
    key: item.productId && isKnown ? lineKey(productId, optionIds) : `${GONE} ${item.id}`,
    productId,
    optionIds,
    ...(item.grams === null ? { pieces: item.pieces ?? 1 } : { grams: item.grams }),
    name: item.name,
    nameEn: item.nameEn,
    optionNames: options.map(({ name, nameEn }) => ({ name, nameEn })),
    unitCents: item.unitCents,
    beforeCents: item.beforeCents > item.unitCents ? item.beforeCents : null,
  }
}

/** Puts an old order in the cart, and opens it. If the cart is from another store, the page asks first. */
export function useOrderAgain() {
  const { t } = useTranslation()
  const client = usePublicClient()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    async mutationFn(order: MyOrderSummary) {
      const store = await queryClient.fetchQuery(storeQuery(client, order.storeId))
      if (!store) throw new AppError('store_not_available')
      return cartActions.addAll(
        { id: store.id, name: store.name, nameEn: store.nameEn, centerId: store.center.id },
        order.items.map((item) => toCartLine(item, store)),
      )
    },
    onSuccess(result) {
      if (result === 'full') toast.error(t('cart.full'))
      if (result === 'added') void navigate({ to: '/cart' })
    },
    onError: (error) => toast.error(t(`errors.${error instanceof AppError ? error.code : 'unknown'}`)),
  })
}
