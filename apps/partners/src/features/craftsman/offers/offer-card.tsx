import type { CraftOffer } from '@laffa/api'
import { type Crafting, formatDate, joinList, nameIn, timeAgo } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { WhenBadge } from '@laffa/web-core/components/when-badge'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ProblemPhotos } from '../jobs/problem-photos'

type OfferCardProps = {
  offer: CraftOffer
  /** Missing for a moment if an admin just took the trade from them. */
  trade: Crafting['trades'][number] | undefined
  now: number
  onAccept(): void
}

/** Everything a craftsman may know before they take it: where, when, and what for. */
export function OfferCard({ offer, trade, now, onAccept }: OfferCardProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const zone = nameIn(locale, offer.zone)
  const name = trade && nameIn(locale, trade)
  const ago = timeAgo(offer.createdAt, now)
  return (
    <article aria-label={joinList(locale, name ? [name, zone] : [zone])} className="h-full">
      <Card className="flex h-full flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <WhenBadge when={offer} now={now} />
          <span className="text-hint text-muted-foreground">{ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDate(offer.createdAt, locale)}</span>
        </div>
        <div className="flex items-center gap-3">
          <SectionTile size="sm" color="purple" icon={trade?.icon ?? 'wrench'} />
          <div className="min-w-0">
            <p className="font-extrabold wrap-anywhere">{name}</p>
            <p className="flex items-center gap-1 text-hint text-muted-foreground">
              <MapPin aria-hidden className="size-3.5 shrink-0" />
              <span className="min-w-0 wrap-anywhere">{zone}</span>
            </p>
          </div>
        </div>
        <p className="text-small whitespace-pre-line wrap-anywhere">
          <bdi>{offer.description}</bdi>
        </p>
        <ProblemPhotos paths={offer.photos} />
        <Button type="button" block onClick={onAccept} className="mt-auto">
          {t('craftsman.offers.accept')}
        </Button>
      </Card>
    </article>
  )
}
