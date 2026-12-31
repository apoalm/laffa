import type { StoreReview } from '@laffa/api'
import { formatDate, timeAgo } from '@laffa/shared'
import { Stars } from '@laffa/ui/components/stars'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { useNow } from '../shell/use-now'

export function Reply({ title, children }: { title: string; children: string }) {
  return (
    <div className="mt-2 w-full rounded-xl bg-background p-3 text-start text-small">
      <h3 className="text-hint font-extrabold">{title}</h3>
      <OwnText lines="all">{children}</OwnText>
    </div>
  )
}

/** What somebody said about a store or a craftsman. `replyTitle` says who answered. */
export function ReviewItem({ review, replyTitle }: { review: StoreReview; replyTitle: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const ago = timeAgo(review.createdAt, useNow())
  return (
    <article aria-labelledby={id} className="flex flex-col items-start gap-1 py-4">
      <div className="flex w-full items-baseline justify-between gap-3">
        <h2 id={id} className="text-body font-extrabold">
          <bdi>{review.name}</bdi>
        </h2>
        <time dateTime={review.createdAt} className="shrink-0 text-hint text-muted-foreground">
          {ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDate(review.createdAt, locale)}
        </time>
      </div>
      <Stars value={review.stars} label={t('review.star', { count: review.stars })} />
      {review.comment && (
        <OwnText lines="all" className="text-small">
          {review.comment}
        </OwnText>
      )}
      {review.reply && <Reply title={replyTitle}>{review.reply}</Reply>}
    </article>
  )
}
