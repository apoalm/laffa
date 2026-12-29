import type { ChatFilter } from '@laffa/api'
import { createFileRoute } from '@tanstack/react-router'

import { PartnerPanel } from '../../../features/admin/partners/partner-panel'

export const Route = createFileRoute('/_app/admin/partners/$partnerId')({ component: OnePartner })

function OnePartner() {
  const { partnerId } = Route.useParams()
  const { tab, chats } = Route.useSearch()
  const navigate = Route.useNavigate()
  const show = (next: ChatFilter | undefined) => void navigate({ search: { tab, chats: next }, replace: true, resetScroll: false })
  return (
    <PartnerPanel
      key={partnerId}
      id={partnerId}
      tab={tab}
      chats={{ isShown: chats !== undefined, filter: chats ?? 'all', onShow: (isShown) => show(isShown ? 'all' : undefined), onFilter: show }}
    />
  )
}
