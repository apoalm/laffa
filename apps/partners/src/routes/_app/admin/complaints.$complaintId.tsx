import { createFileRoute } from '@tanstack/react-router'

import { ComplaintDetail } from '../../../features/admin/complaints/complaint-detail'

export const Route = createFileRoute('/_app/admin/complaints/$complaintId')({ component: OpenComplaint })

function OpenComplaint() {
  const { complaintId } = Route.useParams()
  return <ComplaintDetail key={complaintId} id={complaintId} tab={Route.useSearch().tab} />
}
