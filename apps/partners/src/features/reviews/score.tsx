import { Card } from '@laffa/ui/components/card'
import { Stars } from '@laffa/ui/components/stars'
import { useTranslation } from 'react-i18next'

/** The average of all the stars. `children` says how many there are. */
export function Score({ rating, children }: { rating: number; children: string }) {
  const { t } = useTranslation()
  return (
    <Card className="flex items-center gap-4">
      <p className="text-display">{rating.toFixed(1)}</p>
      <div className="min-w-0">
        <Stars value={rating} label={t('reviews.stars', { count: Math.round(rating) })} />
        <p className="text-small text-muted-foreground">{children}</p>
      </div>
    </Card>
  )
}
