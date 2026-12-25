import type { Section, StoreProduct, StoreSummary } from '@laffa/api'
import { amountOf, GRAMS_STEP, kilosText, lineKey, MAX_GRAMS, MAX_PIECES } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Stepper } from '@laffa/ui/components/stepper'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Clock, FileText, Plus } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { ownName } from '../../lib/names'
import { cartActions, useCart } from '../cart/cart-store'
import { toLine, useAddToCart } from '../cart/use-add-to-cart'
import { ItemPicture } from './item-picture'
import { ItemPrice } from './item-price'

/** How much one press adds, and the most that a line holds. */
export const stepOf = (unit: StoreProduct['unit']) => (unit === 'kg' ? { step: GRAMS_STEP, max: MAX_GRAMS } : { step: 1, max: MAX_PIECES })

export function useAmountText() {
  const { t } = useTranslation()
  return (unit: StoreProduct['unit'], amount: number) => (unit === 'kg' ? t('item.kilos', { amount: kilosText(amount) }) : String(amount))
}

type ItemCardProps = {
  product: StoreProduct
  store: StoreSummary & { centerId: number }
  section: Pick<Section, 'color' | 'icon'> | undefined
  now: number
  canOrder: boolean
  /** When the store opens, if it is closed. */
  opens: string | null
  /** Shows the item with its choices. */
  onOpen(): void
  /** In the place of the name, with the words of a search marked in it. */
  title?: ReactNode
  /** Under the name, in the place of the description. */
  note?: string
}

export function ItemCard({ product, store, section, now, canOrder, opens, onOpen, title, note }: ItemCardProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const amountText = useAmountText()
  const add = useAddToCart()
  const { cart } = useCart()
  const name = ownName(locale, product)
  const titleId = useId()
  const isSoldOut = !product.isAvailable
  const { step, max } = stepOf(product.unit)

  const own = cart?.storeId === store.id ? cart.lines.filter(({ productId }) => productId === product.id) : []
  // An item with choices can be there more than once, so its amounts are changed in the cart.
  const line = product.hasOptions ? undefined : own.find(({ key }) => key === lineKey(product.id, []))
  const count = own.reduce((sum, one) => sum + (one.pieces ?? 1), 0)

  // The button that was pressed gives its place to the other one, and hands the keyboard over.
  const card = useRef<HTMLElement>(null)
  const keepFocus = useRef(false)
  const isCounted = line !== undefined
  useEffect(() => {
    if (!keepFocus.current) return
    keepFocus.current = false
    card.current?.querySelector<HTMLElement>('[data-add], [data-count] button:last-child')?.focus()
  }, [isCounted])

  function onAdd() {
    if (product.hasOptions) return onOpen()
    keepFocus.current = true
    add({ id: store.id, name: store.name, nameEn: store.nameEn, centerId: store.centerId }, toLine(product, store.offers, now, { options: [], amount: step }))
  }

  return (
    <article ref={card} aria-labelledby={titleId} className={cn('relative flex rounded-xl border-2 border-transparent bg-card shadow-sm', own.length > 0 && 'border-orange-500')}>
      <div className="flex min-w-0 flex-1 flex-col p-2.5">
        <h3 id={titleId} className={cn('text-body leading-6 font-extrabold wrap-anywhere', isSoldOut && 'text-muted-foreground')}>
          {/* The whole card opens the item, and what lies on it stays on top. */}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOpen}
            className="cursor-pointer text-start after:absolute after:inset-0 after:rounded-xl focus-visible:outline-hidden focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
          >
            {title ?? <bdi>{name}</bdi>}
          </button>
        </h3>
        {note
          ? <OwnText className="text-small text-muted-foreground">{note}</OwnText>
          : product.description && (
              <OwnText lines={2} className="text-small text-muted-foreground">
                {product.description}
              </OwnText>
            )}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <ItemPrice product={product} offers={store.offers} now={now} dim={isSoldOut} />
          {isSoldOut && <Badge variant="soldout">{t('item.soldOut')}</Badge>}
          {product.requiresPrescription && (
            <Badge variant="rx">
              <FileText aria-hidden />
              {t('item.needsRx')}
            </Badge>
          )}
          {!isSoldOut && !canOrder && opens && (
            <Badge variant="closed">
              <Clock aria-hidden />
              {t('store.opensShort', { time: opens })}
            </Badge>
          )}
          {product.hasOptions && count > 0 && <Badge variant="solid">{`× ${count}`}</Badge>}
          {line && canOrder && (
            <span data-count>
            <Stepper
              value={amountOf(line)}
              onChange={(amount) => {
                keepFocus.current = amount === 0
                cartActions.setAmount(line.key, amount)
              }}
              text={amountText(product.unit, amountOf(line))}
              step={step}
              max={max}
              lessLabel={t('item.less', { name })}
              moreLabel={t('item.more', { name })}
              removeLabel={t('item.less', { name })}
              hasBin={false}
              className="relative z-10"
            />
            </span>
          )}
        </div>
      </div>
      <div className="relative shrink-0 p-2.5 ps-0">
        <ItemPicture product={product} section={section} dim={isSoldOut} />
        {!isSoldOut && !(line && canOrder) && (
          <button
            type="button"
            data-add
            aria-label={t('item.addNamed', { name })}
            disabled={!canOrder || product.requiresPrescription}
            onClick={onAdd}
            className="absolute end-1 bottom-1 z-10 flex size-11 cursor-pointer items-center justify-center rounded-full bg-card text-orange-600 shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:bg-sand-200 disabled:text-sand-600"
          >
            <Plus aria-hidden className="size-5" />
          </button>
        )}
      </div>
    </article>
  )
}

