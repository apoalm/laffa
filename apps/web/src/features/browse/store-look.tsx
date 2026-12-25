import type { Section, StoreSummary } from '@laffa/api'
import { opensText, type StoreStatus } from '@laffa/shared'
import { BrandIcon } from '@laffa/ui/components/brand-icon'
import { brandColors } from '@laffa/ui/lib/brand-colors'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { CirclePause, Clock, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { imageUrl } from '../../env'
import { ownName } from '../../lib/names'

type Look = Pick<Section, 'color' | 'icon'>
/** Until the sections load, or for one that was hidden. */
const PLAIN: Look = { color: 'navy', icon: 'store' }

/** The photo of a store, or the color and the icon of its section. */
export function StoreCover({ store, section = PLAIN, dim, className }: { store: Pick<StoreSummary, 'coverPath'>; section?: Look; dim?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'flex w-full items-center justify-center overflow-hidden',
        brandColors[section.color].cover,
        dim && 'opacity-45 grayscale',
        className,
      )}
    >
      {store.coverPath ? (
        <img src={imageUrl(store.coverPath)} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <BrandIcon name={section.icon} strokeWidth={1.75} className="size-12 opacity-60" />
      )}
    </span>
  )
}

const LOGOS = { sm: 'size-10 text-body', default: 'size-14 text-h3', lg: 'size-16 text-h2', xl: 'size-24 text-display' }

type StoreLogoProps = {
  store: Pick<StoreSummary, 'logoPath' | 'name' | 'nameEn'>
  section?: Look
  dim?: boolean
  size?: keyof typeof LOGOS
  className?: string
}

/** The logo of a store, or its first letter. */
export function StoreLogo({ store, section = PLAIN, dim, size = 'default', className }: StoreLogoProps) {
  const locale = useLocale()
  const { solid } = brandColors[section.color]
  return (
    <span
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full font-extrabold text-white', solid, LOGOS[size], dim && 'opacity-45 grayscale', className)}
    >
      {store.logoPath ? (
        <img src={imageUrl(store.logoPath)} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        // An emoji or a letter with marks is more than one unit of a string.
        [...ownName(locale, store).trim()][0]
      )}
    </span>
  )
}

/** The stars of a store with how many people gave them. */
export function Rating({ store }: { store: Pick<StoreSummary, 'rating' | 'ratingCount'> }) {
  const { t } = useTranslation()
  if (store.rating === null) return null
  return (
    <span className="inline-flex items-center gap-1">
      <Star aria-hidden className="size-4 shrink-0 fill-yellow-500 text-yellow-500" />
      <span className="font-extrabold text-foreground">{store.rating.toFixed(1)}</span>
      <span>({t('store.reviewCount', { count: store.ratingCount })})</span>
    </span>
  )
}

/** Why a store takes no orders, or nothing while it is open. */
export function ClosedLine({ status, now }: { status: StoreStatus; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (status.state === 'open') return null
  const opens = opensText(t, status, now, locale)
  const isPaused = status.state === 'paused'
  const Icon = isPaused ? CirclePause : Clock
  return (
    <span className={cn('flex items-center gap-1.5 text-small', isPaused ? 'text-yellow-800' : 'text-sand-800')}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {isPaused ? t('store.pausedLong') : opens ? t('store.opensAt', { time: opens }) : t('store.closed')}
    </span>
  )
}

