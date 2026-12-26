import { formatPrice } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Info, User } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { minOrderMissing } from './cart-notices'
import type { CartQuote } from './use-cart-quote'
import { leaveToSignIn } from './welcome-back'

type PlaceBarProps = {
  state: CartQuote
  isGuest: boolean
  /** Something on the page has to change first. */
  isBlocked: boolean
  /** Who they are, or where it goes, is not known yet. */
  isLoading: boolean
  isPending: boolean
  onPlace(): void
  /** Why the last press did nothing. */
  children?: ReactNode
}

/** The one button of the page. A guest signs in first, and comes back. */
export function PlaceBar({ state, isGuest, isBlocked, isLoading, isPending, onPlace, children }: PlaceBarProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { quote, dueCents, isOld } = state
  if (isGuest) {
    return (
      <BottomBar>
        <p className="flex items-start gap-1.5 text-small">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t('cart.signInHint')}
        </p>
        <Button asChild block>
          <Link to="/login" search={{ redirect: '/cart' }} onClick={leaveToSignIn}>
            <User aria-hidden />
            {t('cart.signIn')}
          </Link>
        </Button>
      </BottomBar>
    )
  }
  const isWaiting = isLoading || state.isLoading

  function label() {
    if (!quote) return t(isWaiting ? 'common.loading' : 'cart.title')
    if (quote.isBelowMin) return t('cart.belowMinButton', { missing: formatPrice(minOrderMissing(quote), locale) })
    // Without an area there is no total. The press leads to it.
    return quote.deliveryFeeCents === null ? t('place.pickZone') : t('cart.place', { price: formatPrice(dueCents, locale) })
  }

  if (!quote && !isWaiting) return null
  return (
    <BottomBar>
      {children}
      <Button type="button" block disabled={!isWaiting && (isBlocked || isOld)} loading={isPending || isWaiting} onClick={onPlace}>
        {label()}
      </Button>
    </BottomBar>
  )
}
