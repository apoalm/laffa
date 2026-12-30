import { formatNumber } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Stars } from '@laffa/ui/components/stars'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

/** The average of all the stars. `children` says how many there are. */
export function Score({ rating, children }: { rating: number; children: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Card className="flex items-center gap-4">
      <p className="text-display">{formatNumber(rating, locale)}</p>
      <div className="min-w-0">
        <Stars value={rating} label={t('reviews.stars', { count: Math.round(rating) })} />
        <p className="text-small text-muted-foreground">{children}</p>
      </div>
    </Card>
  )
}
