import { craftProfileQuery } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { DashboardPage } from '../dashboard/page'
import { ReviewList } from '../reviews/review-list'
import { Score } from '../reviews/score'
import { useCraftShift } from './shift/shift'

export function CraftsmanReviewsPage() {
  const { t } = useTranslation()
  const { userId } = useCraftShift()
  const { data } = useQuery(craftProfileQuery(useSupabase(), userId))
  return (
    <DashboardPage title={t('reviews.title')}>
      <div className="flex flex-col gap-3 lg:max-w-3xl">
        {data?.rating != null && (
          <Score rating={data.rating}>{`${t('craft.reviews', { count: data.ratingCount })} · ${t('craft.jobs', { count: data.jobs })}`}</Score>
        )}
        <ReviewList kind="craftsman" id={userId} />
      </div>
    </DashboardPage>
  )
}
