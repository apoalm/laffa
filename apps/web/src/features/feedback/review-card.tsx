import type { MyOrder } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { StarsInput } from '@laffa/ui/components/stars-input'
import { Textarea } from '@laffa/ui/components/textarea'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Problem } from '../../components/problem'
import { cartStoreName } from '../../lib/names'
import type { Review } from './use-review'

/** The stars of the store are the review. Its words and the stars of the driver are extra. */
export function ReviewCard({ order, review }: { order: MyOrder; review: Review }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const { draft, change } = review
  const store = cartStoreName(locale, order)
  const nameOf = (count: number) => t('review.star', { count })
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-2xl bg-card p-4 text-center shadow-sm">
      <div>
        <h2 id={titleId} className="text-h3">
          {t('review.title')}
        </h2>
        <p className="text-small text-muted-foreground">{t('review.body')}</p>
      </div>
      <div>
        <p aria-hidden className="text-body font-extrabold wrap-anywhere">
          <bdi>{store}</bdi>
        </p>
        <StarsInput label={store} value={draft.storeStars} onChange={(storeStars) => change({ storeStars })} nameOf={nameOf} />
      </div>
      <Textarea
        aria-label={t('review.comment')}
        placeholder={t('review.comment')}
        maxLength={1000}
        value={draft.comment}
        onChange={(event) => change({ comment: event.target.value })}
        className="text-start"
      />
      {order.driver && (
        <div className="border-t pt-3">
          <p className="flex flex-wrap items-center justify-center gap-2 text-body font-extrabold wrap-anywhere">
            <bdi>{t('review.courier', { name: order.driver.name })}</bdi>
            <Badge variant="closed">{t('common.optional')}</Badge>
          </p>
          <StarsInput
            label={t('review.courier', { name: order.driver.name })}
            value={draft.driverStars}
            onChange={(driverStars) => change({ driverStars })}
            onClear={() => change({ driverStars: null })}
            nameOf={nameOf}
          />
          <p className="text-hint text-muted-foreground">{t('review.courierHint')}</p>
        </div>
      )}
      {review.error !== null && <Problem error={review.error} />}
      <Button type="button" block disabled={draft.storeStars === null} loading={review.isPending} onClick={review.send}>
        {t('review.send')}
      </Button>
    </section>
  )
}
