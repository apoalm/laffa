import type { DriverOffer } from '@laffa/api'
import { formatPrice, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Clock, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { storeName } from '../../orders/route-text'
import { minutesUntil } from '../orders/order-state'

function Stop({ name, hint, isLast }: { name: ReactNode; hint: string; isLast?: boolean }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden className="flex flex-col items-center pt-1.5">
        <span className={cn('size-3.5 shrink-0 rounded-full border-3', isLast ? 'border-orange-600 bg-orange-600' : 'border-navy-800 bg-card')} />
        {!isLast && <span className="-mb-2.5 w-0.5 flex-1 bg-sand-300" />}
      </span>
      <p className="min-w-0 pb-2.5">
        <span className="block font-extrabold wrap-anywhere">{name}</span>
        <span className="block text-hint text-muted-foreground">{hint}</span>
      </p>
    </div>
  )
}

/** Everything a driver may know before they take it: the way and the money. */
export function OfferCard({ offer, now, onAccept }: { offer: DriverOffer; now: number; onAccept(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const store = storeName(locale, offer)
  const minutes = minutesUntil(offer.readyAt, now)
  const money = [
    ['pay', offer.payCents],
    ['collect', offer.collectCents],
    ['earn', offer.earnCents],
  ] as const
  return (
    <article aria-label={store}>
      <Card className="flex h-full flex-col">
        <Badge variant={minutes ? 'paused' : 'open'} className="mb-2.5 self-start">
          <Clock aria-hidden />
          {minutes ? t('driver.offers.readyIn', { count: minutes }) : t('driver.offers.ready')}
        </Badge>
        <Stop name={<bdi>{store}</bdi>} hint={nameIn(locale, offer.storeZone)} />
        <Stop name={nameIn(locale, offer.zone)} hint={t('driver.offers.customerZone')} isLast />
        <dl className="mt-auto flex flex-wrap gap-2">
          {money.map(([name, cents]) => (
            <div key={name} className={cn('flex-1 rounded-xl bg-background px-2.5 py-2 whitespace-nowrap', name === 'earn' && 'bg-teal-50 text-teal-700')}>
              <dt className={cn('text-caption', name !== 'earn' && 'text-muted-foreground')}>{t(`driver.offers.${name}`)}</dt>
              <dd className="font-extrabold">{formatPrice(cents, locale)}</dd>
            </div>
          ))}
        </dl>
        {offer.laffaCents > 0 && (
          <p className="mt-2 flex items-center gap-2 rounded-xl bg-teal-50 px-2.5 py-2 text-small text-teal-700">
            <Wallet aria-hidden className="size-4 shrink-0" />
            {t('driver.offers.laffaAdds', { amount: formatPrice(offer.laffaCents, locale) })}
          </p>
        )}
        <Button type="button" block onClick={onAccept} className="mt-3">
          {t('driver.offers.accept')}
        </Button>
      </Card>
    </article>
  )
}
