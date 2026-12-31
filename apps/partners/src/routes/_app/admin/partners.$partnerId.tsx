import type { ChatFilter } from '@laffa/api'
import { createFileRoute } from '@tanstack/react-router'

import { PartnerPanel } from '../../../features/admin/partners/partner-panel'

export const Route = createFileRoute('/_app/admin/partners/$partnerId')({ component: OnePartner })

function OnePartner() {
  const { partnerId } = Route.useParams()
  const { tab, chats, reviews } = Route.useSearch()
  const navigate = Route.useNavigate()
  const show = (next: { chats?: ChatFilter; reviews?: true }) => void navigate({ search: { tab, ...next }, replace: true, resetScroll: false })
  return (
    <PartnerPanel
      key={partnerId}
      id={partnerId}
      tab={tab}
      views={{
        shown: chats ? 'chats' : reviews ? 'reviews' : 'details',
        filter: chats ?? 'all',
        onShow: (view) => show(view === 'chats' ? { chats: 'all' } : view === 'reviews' ? { reviews: true } : {}),
        onFilter: (filter) => show({ chats: filter }),
      }}
    />
  )
}
