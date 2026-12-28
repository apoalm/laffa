import { type CartLine, formatPrice, lineCents, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { RxBadge } from '../../components/rx-badge'
import { cartStoreName, ownName } from '../../lib/names'
import { cartActions, useCart } from '../cart/cart-store'
import { CartSummary } from '../cart/cart-summary'
import { LineStepper } from '../cart/line-stepper'
import { PickZone } from '../cart/pick-zone'
import { type CartQuote, useCartQuote } from '../cart/use-cart-quote'
import { usePlace } from '../place/use-place'

function PanelLine({ line, lineOf }: { line: CartLine; lineOf: CartQuote['lineOf'] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { priced, problem, needsPrescription } = lineOf(line)
  return (
    <li className={cn('flex items-center justify-between gap-3 py-3', problem && '-mx-2 rounded-xl bg-red-50 px-2')}>
      <div className="min-w-0">
        <p className={cn('text-small font-extrabold wrap-anywhere', problem && 'text-muted-foreground line-through')}>
          <bdi>{ownName(locale, line)}</bdi>
        </p>
        {line.optionNames.length > 0 && (
          <p className="text-hint text-muted-foreground">
            <bdi>{line.optionNames.map((option) => ownName(locale, option)).join(' · ')}</bdi>
          </p>
        )}
        {problem ? (
          <p className="text-hint font-semibold text-red-700">
            {problem === 'options'
              ? t('cart.optionsChanged', { name: ownName(locale, line) })
              : t('item.soldOut')}
          </p>
        ) : (
          <p className="text-small font-extrabold">{formatPrice(priced?.totalCents ?? lineCents(line), locale)}</p>
        )}
        {needsPrescription && <RxBadge />}
      </div>
      {problem ? (
        <Button type="button" variant="ghost" onClick={() => cartActions.remove(line.key)} className="px-3 text-small text-danger">
          {t('cart.removeItem')}
        </Button>
      ) : (
        <LineStepper line={line} canRemove />
      )}
    </li>
  )
}

/** The cart beside the menu of a wide screen, whatever store it is from. */
export function CartPanel() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { cart } = useCart()
  const state = useCartQuote()
  const { zone } = usePlace()
  if (!cart) return null
  const { quote, isOld, lineOf } = state
  const price = quote && !isOld && quote.deliveryFeeCents !== null ? formatPrice(quote.totalCents, locale) : null
  return (
    <aside aria-label={t('cart.yours')} className="flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-sm max-lg:hidden">
      <div>
        <h2 className="text-h3">{t('cart.yours')}</h2>
        <p className="text-small text-muted-foreground">
          {t('cart.from')} <bdi>{cartStoreName(locale, cart)}</bdi>
        </p>
        {quote && quote.state !== 'open' && (
          <p className="text-small font-extrabold text-yellow-800">{t(quote.state === 'paused' ? 'store.pausedLong' : 'store.closedTitle')}</p>
        )}
      </div>
      <ul className="max-h-80 divide-y divide-sand-200 overflow-y-auto">
        {cart.lines.map((line) => (
          <PanelLine key={line.key} line={line} lineOf={lineOf} />
        ))}
      </ul>
      <div>
        <CartSummary
          state={state}
          zone={zone && nameIn(locale, zone)}
          pickZone={<PickZone centerId={cart.centerId} isChange={(quote?.deliveryFeeCents ?? null) !== null} />}
        />
      </div>
      <Button asChild block>
        <Link to="/cart">{price ? t('cart.checkout', { price }) : t('cart.title')}</Link>
      </Button>
    </aside>
  )
}
