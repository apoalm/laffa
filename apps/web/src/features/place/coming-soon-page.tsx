import { nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePlace } from './use-place'

const PETALS = [
  { turn: -48, look: 'fill-yellow-500' },
  { turn: -17, look: 'fill-purple-600' },
  { turn: 17, look: 'fill-teal-500' },
  { turn: 48, look: 'fill-orange-500' },
]

/** The fan of the logo, opening from a pin on the map. */
function Fan() {
  return (
    <div aria-hidden className="relative size-55">
      <svg viewBox="0 0 220 220" className="size-full">
        <circle cx="110" cy="110" r="108" className="fill-sand-200" />
        {PETALS.map(({ turn, look }) => (
          <rect key={turn} x="82" y="32" width="56" height="130" rx="28" transform={`rotate(${turn} 110 158)`} className={look} />
        ))}
        <circle cx="12" cy="42" r="7" className="fill-yellow-500" />
        <circle cx="210" cy="56" r="6" className="fill-teal-500" />
        <rect x="6" y="162" width="12" height="12" rx="3" transform="rotate(-12 12 168)" className="fill-orange-500" />
        <rect x="200" y="156" width="14" height="14" rx="4" transform="rotate(18 207 163)" className="fill-purple-600" />
      </svg>
      <span className="absolute inset-x-0 bottom-9 mx-auto flex size-13 items-center justify-center rounded-full bg-navy-800 text-white">
        <MapPin className="size-6" />
      </span>
    </div>
  )
}

/** In the place of every page of a town that did not open yet. */
export function ComingSoonPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { governorate, center } = usePlace()
  if (!governorate || !center) return null
  const town = nameIn(locale, center)
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-phone flex-col px-5 pt-4 pb-6">
      <div className="flex justify-end">
        <LanguageButton />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Fan />
        <Badge variant="soon" className="mt-5">
          {t('place.soon')}
        </Badge>
        <h1 className="mt-3 text-h1">{t('place.soonTitle', { town })}</h1>
        <p className="mt-2 max-w-80 text-muted-foreground">{t('place.soonBody')}</p>
        <p className="mt-3 flex items-center gap-2 font-semibold">
          <MapPin aria-hidden className="size-5" />
          <span>{`${town} · ${nameIn(locale, governorate)}`}</span>
        </p>
      </div>
      <Button asChild block className="mt-6">
        <Link to="/town">{t('place.other')}</Link>
      </Button>
    </main>
  )
}
