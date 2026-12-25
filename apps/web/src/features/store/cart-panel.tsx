import { amountOf, type CartLine, formatPrice, GRAMS_STEP, lineCents, MAX_GRAMS, MAX_PIECES } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Stepper } from '@laffa/ui/components/stepper'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ownName } from '../../lib/names'
import { cartActions, useCart } from '../cart/cart-store'
import { SummaryRows } from '../cart/summary-rows'
import { useCartQuote } from '../cart/use-cart-quote'
import { useAmountText } from './item-card'

/** The amount of a line, with a bin at the last step. */
export function LineStepper({ line, className }: { line: CartLine; className?: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const amountText = useAmountText()
  const name = ownName(locale, line)
  const isWeight = line.grams !== undefined
  return (
    <Stepper
      size="sm"
      value={amountOf(line)}
      onChange={(amount) => cartActions.setAmount(line.key, amount)}
      text={amountText(isWeight ? 'kg' : 'piece', amountOf(line))}
      step={isWeight ? GRAMS_STEP : 1}
      max={isWeight ? MAX_GRAMS : MAX_PIECES}
      lessLabel={t('item.less', { name })}
      moreLabel={t('item.more', { name })}
      removeLabel={`${t('common.remove')} ${name}`}
      className={className}
    />
  )
}

/** The cart beside the menu of a wide screen, whatever store it is from. */
export function CartPanel() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { cart } = useCart()
  const quote = useCartQuote()
  if (!cart) return null
  return (
    <aside aria-label={t('cart.yours')} className="flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-sm max-lg:hidden">
      <div>
        <h2 className="text-h3">{t('cart.yours')}</h2>
        <p className="text-small text-muted-foreground">
          {t('cart.from')} <bdi>{cart.storeName}</bdi>
        </p>
      </div>
      <ul className="max-h-80 divide-y divide-sand-200 overflow-y-auto">
        {cart.lines.map((line) => (
          <li key={line.key} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-small font-extrabold wrap-anywhere">
                <bdi>{ownName(locale, line)}</bdi>
              </p>
              {line.optionNames.length > 0 && <p className="text-hint text-muted-foreground">{line.optionNames.join(' · ')}</p>}
              <p className="text-small font-extrabold">{formatPrice(lineCents(line), locale)}</p>
            </div>
            <LineStepper line={line} />
          </li>
        ))}
      </ul>
      {quote.data ? (
        <SummaryRows quote={quote.data} isOld={quote.isPlaceholderData} pickZone={t('place.pickZone')} />
      ) : (
        quote.isError && <LoadFailed error={quote.error} isRetrying={quote.isFetching} onRetry={() => void quote.refetch()} />
      )}
      <Button asChild block>
        <Link to="/cart">
          {quote.data && !quote.isPlaceholderData ? t('cart.checkout', { price: formatPrice(quote.data.totalCents, locale) }) : t('cart.title')}
        </Link>
      </Button>
    </aside>
  )
}
