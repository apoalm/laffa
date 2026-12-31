import { type OwnReview, type ReviewKind, REVIEWS_KEY, setReviewHidden } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useChange } from '../../dashboard/use-change'
import { ReviewList } from '../../reviews/review-list'

/** What customers said about a store or a craftsman. An admin hides words that hurt, and the stars count all the same. */
export function PartnerReviews({ kind, id }: { kind: ReviewKind; id: string }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const [hiding, setHiding] = useState<OwnReview | null>(null)
  const change = useChange(REVIEWS_KEY, (review: OwnReview) => setReviewHidden(client, kind, review.id, !review.isHidden), { onDone: () => setHiding(null) })
  const actionOf = (review: OwnReview) => {
    if (review.isHidden) {
      return (
        <Button type="button" variant="secondary" loading={change.isPending && change.variables.id === review.id} onClick={() => change.mutate(review)} className="mt-2 min-h-11 px-5 text-small">
          <Eye aria-hidden />
          {t('reviews.show')}
        </Button>
      )
    }
    // Stars alone say nothing that could be hidden.
    if (!review.comment) return null
    return (
      <Button type="button" variant="secondary" onClick={() => setHiding(review)} className="mt-2 min-h-11 px-5 text-small">
        <EyeOff aria-hidden />
        {t('reviews.hide')}
      </Button>
    )
  }
  return (
    <>
      <ReviewList kind={kind} id={id} replyTitle={t('reviews.theReply')} actionOf={actionOf} />
      <ConfirmSheet
        open={hiding !== null}
        onOpenChange={() => setHiding(null)}
        title={t('reviews.hideTitle')}
        hint={t('reviews.hideBody')}
        confirmLabel={t('reviews.hideConfirm')}
        cancelLabel={t('common.back')}
        pending={change.isPending}
        onConfirm={() => hiding && change.mutate(hiding)}
      />
    </>
  )
}
