import { nameIn } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { ChevronDown, CircleAlert, MapPin } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlace } from '../place/use-place'
import { ZoneSheet } from '../place/zone-sheet'

/** Where things go. It stands out until an area is chosen, because nobody can order without one. */
export function DeliverTo({ className }: { className?: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [isOpen, setIsOpen] = useState(false)
  const { center, zone } = usePlace()
  if (!center) return <span className={cn('min-w-0 flex-1 lg:flex-none', className)} />
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className={cn(
          'flex h-12 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-transparent bg-background ps-1.5 pe-3 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:flex-none lg:basis-72',
          !zone && 'border-orange-600 bg-orange-50',
          className,
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">
          <MapPin aria-hidden className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-caption font-normal text-muted-foreground">{t('place.deliverTo')}</span>
          <span className={cn('block truncate text-small leading-5 font-extrabold', !zone && 'text-orange-700')}>
            {zone ? `${nameIn(locale, center)} · ${nameIn(locale, zone)}` : t('place.pickZone')}
          </span>
        </span>
        {zone ? (
          <span className="text-caption text-orange-600">{t('place.change')}</span>
        ) : (
          <ChevronDown aria-hidden className="size-4 shrink-0 text-orange-700" />
        )}
      </button>
      <ZoneSheet open={isOpen} onOpenChange={setIsOpen} />
    </>
  )
}

/** Under the header, until there is an area. */
export function ZoneHint({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { center, zone } = usePlace()
  if (!center || zone) return null
  return (
    <p className={cn('flex items-center gap-1.5 text-small text-orange-700', className)}>
      <CircleAlert aria-hidden className="size-4 shrink-0" />
      {t('place.pickZoneFirst')}
    </p>
  )
}
