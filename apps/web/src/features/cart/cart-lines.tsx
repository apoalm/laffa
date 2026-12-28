import type { StorePage } from '@laffa/api'
import { type Cart, type CartLine, formatPrice, lineCents } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Plus, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { RxBadge } from '../../components/rx-badge'
import { cartStoreName, ownName } from '../../lib/names'
import { StoreLogo } from '../browse/store-look'
import { ItemPicture } from '../store/item-picture'
import { WasPrice } from '../store/item-price'
import { cartActions } from './cart-store'
import { LineStepper } from './line-stepper'
import type { CartQuote } from './use-cart-quote'

type LineProps = {
  line: CartLine
  lineOf: CartQuote['lineOf']
  store: StorePage | null | undefined
  onRemove(): void
}

function Line({ line, lineOf, store, onRemove }: LineProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const name = ownName(locale, line)
  const product = store?.categories.flatMap(({ products }) => products).find(({ id }) => id === line.productId)
  const { priced, problem, needsPrescription } = lineOf(line)
  const cents = priced?.totalCents ?? lineCents(line)
  const before = priced ? priced.originalCents : line.beforeCents === null ? null : lineCents({ ...line, unitCents: line.beforeCents })
  return (
    <li className={cn('flex gap-3 px-4 py-4', problem && 'border-s-3 border-danger bg-red-50')}>
      <ItemPicture product={{ imagePath: product?.imagePath ?? null }} section={store?.section} size="sm" dim={problem !== null} />
      <div className="min-w-0 flex-1">
        <p className={cn('text-option font-extrabold wrap-anywhere', problem && 'text-muted-foreground line-through')}>
          <bdi>{name}</bdi>
        </p>
        {line.optionNames.length > 0 && (
          <p className="text-hint text-muted-foreground">
            <bdi>{line.optionNames.map((option) => ownName(locale, option)).join(' · ')}</bdi>
          </p>
        )}
        {problem ? (
          problem !== 'options' && <p className="text-hint font-semibold text-red-700">{t('item.soldOut')}</p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-2 text-option font-extrabold">
            <span className={cn(before !== null && before > cents && 'text-success')}>{formatPrice(cents, locale)}</span>
            {before !== null && before > cents && <WasPrice cents={before} />}
          </p>
        )}
        {needsPrescription && <RxBadge />}
      </div>
      <div className="flex shrink-0 flex-col items-end">
        {problem ? (
          <Button type="button" variant="outline" onClick={onRemove} className="px-4 text-small text-danger">
            <Trash2 aria-hidden />
            {t('cart.removeItem')}
          </Button>
        ) : (
          <>
            <LineStepper line={line} />
            <button
              type="button"
              aria-label={`${t('common.remove')} ${name}`}
              onClick={onRemove}
              className="-mb-2 flex h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-hint text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Trash2 aria-hidden className="size-4" />
              {t('common.remove')}
            </button>
          </>
        )}
      </div>
    </li>
  )
}

type CartLinesProps = { cart: NonNullable<Cart>; lineOf: CartQuote['lineOf']; store: StorePage | null | undefined }

export function CartLines({ cart, lineOf, store }: CartLinesProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const list = useRef<HTMLUListElement>(null)

  function remove(key: string) {
    cartActions.remove(key)
    // The button goes with its line, and the keyboard would be sent to the top of the page.
    list.current?.focus()
  }

  return (
    <section aria-label={t('cart.items')} className="overflow-hidden rounded-2xl bg-card shadow-sm">
      <div className="flex items-center gap-3 px-4 pt-4 pb-2">
        <StoreLogo store={store ?? { name: cart.storeName, nameEn: cart.storeNameEn, logoPath: null }} section={store?.section} size="sm" />
        <p className="min-w-0 flex-1 text-small text-muted-foreground">
          {t('cart.from')}
          <span className="block text-body leading-5 font-extrabold text-foreground wrap-anywhere">
            <bdi>{cartStoreName(locale, cart)}</bdi>
          </span>
        </p>
        <Link
          to="/stores/$storeId"
          params={{ storeId: cart.storeId }}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg text-small font-extrabold text-orange-600 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Plus aria-hidden className="size-4" />
          {t('cart.addMore')}
        </Link>
      </div>
      <ul ref={list} tabIndex={-1} className="divide-y divide-sand-200 outline-hidden">
        {cart.lines.map((line) => (
          <Line key={line.key} line={line} lineOf={lineOf} store={store} onRemove={() => remove(line.key)} />
        ))}
      </ul>
    </section>
  )
}
