import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { CraftJobDetail } from '../../../features/craftsman/jobs/job-detail'

export const Route = createFileRoute('/_app/craftsman/requests/$requestId')({ component: OpenRequest })

function OpenRequest() {
  const { requestId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = useNavigate()
  return <CraftJobDetail key={requestId} id={requestId} onClose={() => void navigate({ to: '/craftsman/requests', search: { tab } })} />
}
