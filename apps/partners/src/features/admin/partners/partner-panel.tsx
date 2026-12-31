import { partnerQuery, type PartnerTab } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { Detail } from '../../dashboard/detail'
import { CraftsmanTermsPanel } from './craftsman-terms'
import { isApproved } from './partner-detail'
import { PartnerReview } from './partner-review'
import type { PartnerViews } from './partner-tabs'
import { PartnerTermsPanel } from './partner-terms'

/** The partner who is open in the list. Their status decides what there is to do. */
export function PartnerPanel({ id, tab, views }: { id: string; tab: PartnerTab; views: PartnerViews }) {
  const navigate = useNavigate()
  const partner = useQuery(partnerQuery(useSupabase(), id))
  const close = () => void navigate({ to: '/admin/partners', search: { tab } })
  if (partner.data) {
    const props = { partner: partner.data, seenAt: partner.dataUpdatedAt, onClose: close }
    if (!isApproved(partner.data)) return <PartnerReview {...props} />
    return partner.data.role === 'craftsman' ? <CraftsmanTermsPanel {...props} views={views} /> : <PartnerTermsPanel {...props} views={views} />
  }
  return (
    <Detail onClose={close}>
      {partner.isError ? (
        <LoadFailed error={partner.error} isRetrying={partner.isFetching} onRetry={() => void partner.refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
