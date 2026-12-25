import { statusOf, type StorePage } from '@laffa/api'
import { type CartLine, formatPrice, nameIn, opensText, type Quote } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { CircleAlert, CircleCheck, Moon, ShoppingBag, Split, Tag } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Banner } from '../../components/banner'
import { ownName } from '../../lib/names'
import { OtherTown } from '../place/other-town'
import { findPlace } from '../place/place'
import { usePlace } from '../place/use-place'
import { useNow } from '../shell/use-now'
import type { Problem } from './use-cart-quote'

const tones = {
  wait: 'bg-yellow-100 text-yellow-900',
  stop: 'border border-red-200 bg-red-50 text-red-700',
  good: 'bg-teal-50 text-teal-700',
}

type NoteProps = {
  tone: keyof typeof tones
  icon: ReactNode
  title: string
  children?: ReactNode
  /** How far the cart is, from 0 to 1. */
  progress?: number
}

function Note({ tone, icon, title, children, progress }: NoteProps) {
  return (
    <div role="note" className={cn('flex gap-3 rounded-xl px-4 py-3 text-small [&>svg]:mt-0.5 [&>svg]:size-5 [&>svg]:shrink-0', tones[tone])}>
      {icon}
      <div className="min-w-0 flex-1">
        <p className="font-extrabold wrap-anywhere">{title}</p>
        {children && <p className="wrap-anywhere">{children}</p>}
        {progress !== undefined && (
          <span aria-hidden className="mt-2 block h-1 overflow-hidden rounded-full bg-white">
            <span className="block h-full rounded-full bg-orange-500" style={{ width: `${Math.min(Math.max(progress, 0), 1) * 100}%` }} />
          </span>
        )}
      </div>
    </div>
  )
}

/** Why a line cannot be ordered, and what to do about it. */
function ProblemNote({ line, problem }: { line: CartLine; problem: Problem }) {
  const { t } = useTranslation()
  const name = ownName(useLocale(), line)
  const icon = <CircleAlert aria-hidden />
  if (problem === 'prescription') return <Note tone="stop" icon={icon} title={t('store.rxTitle')}>{t('store.rxBody')}</Note>
  return <Note tone="stop" icon={icon} title={t(problem === 'options' ? 'cart.optionsChanged' : 'cart.soldOut', { name })} />
}

type CartNoticesProps = {
  storeName: string
  centerId: number
  /** Missing until it loads. */
  store: StorePage | null | undefined
  quote: Quote | undefined
  problems: readonly { line: CartLine; problem: Problem }[]
}

export function CartNotices({ storeName, centerId, store, quote, problems }: CartNoticesProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { towns } = usePlace()
  // The limit is the one of the store, wherever the visitor is.
  const town = findPlace(towns.data, { centerId, zoneId: null }).center
  const price = (cents: number) => formatPrice(cents, locale)
  const discount = (offer: { percent: number | null; amountCents: number | null }) =>
    offer.percent === null ? price(offer.amountCents ?? 0) : `${offer.percent}%`

  /** One of them at a time. What stops the order comes before what is only good to know. */
  function amount() {
    if (!quote) return null
    // The minimum counts before the discount on the order.
    const items = quote.itemsTotalCents + quote.orderDiscountCents
    if (quote.isBelowMin) {
      return (
        <Note
          tone="wait"
          icon={<ShoppingBag aria-hidden />}
          title={t('cart.belowMin', { missing: price(quote.minOrderCents - items) })}
          progress={items / quote.minOrderCents}
        >
          {t('cart.belowMinHint', { store: storeName, min: price(quote.minOrderCents) })}
        </Note>
      )
    }
    if (quote.isOverMax) {
      return (
        <Note tone="stop" icon={<Split aria-hidden />} title={t('cart.overMax')}>
          {t('cart.overMaxBody', { town: town && nameIn(locale, town), max: price(quote.maxOrderCents), total: price(quote.itemsTotalCents) })}
        </Note>
      )
    }
    if (quote.nextOffer) {
      const { missingCents, minOrderCents } = quote.nextOffer
      return (
        <Note
          tone="wait"
          icon={<Tag aria-hidden />}
          title={t('cart.nextOffer', { missing: price(missingCents), discount: discount(quote.nextOffer) })}
          progress={items / minOrderCents}
        >
          {t('cart.nextOfferHint', { min: price(minOrderCents) })}
        </Note>
      )
    }
    if (quote.orderDiscountCents > 0) {
      return <Note tone="good" icon={<CircleCheck aria-hidden />} title={t('cart.gotOffer', { discount: price(quote.orderDiscountCents) })} />
    }
    return null
  }

  const opens = store && opensText(t, statusOf(store, now), now, locale)
  return (
    <>
      <OtherTown centerId={centerId} />
      {quote && quote.state !== 'open' && (
        <Banner icon={<Moon aria-hidden className="text-yellow-300" />} title={t(quote.state === 'paused' ? 'store.pausedLong' : 'store.closedTitle')}>
          {quote.state === 'closed' && opens && <p>{t('store.opensAt', { time: opens })}</p>}
        </Banner>
      )}
      {problems.map(({ line, problem }) => (
        <ProblemNote key={line.key} line={line} problem={problem} />
      ))}
      {amount()}
    </>
  )
}
