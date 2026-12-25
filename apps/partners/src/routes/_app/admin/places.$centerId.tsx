import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { CENTER_TABS, CenterDetail } from '../../../features/admin/places/center-detail'

export const Route = createFileRoute('/_app/admin/places/$centerId')({
  validateSearch: z.object({ tab: z.enum(CENTER_TABS).default('zones').catch('zones') }),
  component: OneCenter,
})

function OneCenter() {
  const id = Number(Route.useParams().centerId)
  return <CenterDetail key={id} id={id} tab={Route.useSearch().tab} />
}
