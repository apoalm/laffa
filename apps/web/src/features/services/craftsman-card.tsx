import type { MyService } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Avatar } from '@laffa/ui/components/avatar'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Phone, Star } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { imageUrl } from '../../env'

type Craftsman = NonNullable<MyService['craftsman']>

/** What others thought, and how much they have done. Nothing is made up for somebody who is new. */
function Record({ craftsman: { rating, ratingCount, jobs } }: { craftsman: Craftsman }) {
  const { t } = useTranslation()
  if (rating === null && jobs === 0) return <Badge variant="new">{t('craft.isNew')}</Badge>
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-small text-muted-foreground">
      {rating !== null && (
        <span className="inline-flex items-center gap-1">
          <Star aria-hidden className="size-4 fill-yellow-500 text-yellow-500" />
          <b className="font-extrabold text-foreground">{rating.toFixed(1)}</b> ({t('craft.reviews', { count: ratingCount })})
        </span>
      )}
      {rating !== null && jobs > 0 && <span aria-hidden>•</span>}
      {jobs > 0 && t('craft.jobs', { count: jobs })}
    </p>
  )
}

/** Who comes. The number is there only while there is a job to talk about. */
export function CraftsmanCard({ service, craftsman, children }: { service: Pick<MyService, 'trade'>; craftsman: Craftsman; /** Under all that. */ children?: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const { name, photoPath, phone } = craftsman
  return (
    <section aria-labelledby={titleId}>
      <Card className="flex items-center gap-3">
        <Avatar name={name} src={photoPath ? imageUrl(photoPath) : undefined} />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-body font-extrabold wrap-anywhere">
            <bdi>{name}</bdi>
          </h2>
          <p className="text-small text-muted-foreground">{nameIn(locale, service.trade)}</p>
          <Record craftsman={craftsman} />
          {children}
        </div>
        {phone && (
          <Button asChild size="icon" className="bg-teal-500 hover:bg-teal-600 active:bg-teal-600">
            <a href={`tel:${phone}`} aria-label={t('service.call')}>
              <Phone aria-hidden />
            </a>
          </Button>
        )}
      </Card>
    </section>
  )
}
