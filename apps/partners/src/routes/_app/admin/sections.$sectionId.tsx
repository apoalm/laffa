import { createFileRoute } from '@tanstack/react-router'

import { SectionDetail } from '../../../features/admin/catalog/section-form'

export const Route = createFileRoute('/_app/admin/sections/$sectionId')({ component: OneSection })

function OneSection() {
  const { sectionId } = Route.useParams()
  return <SectionDetail key={sectionId} id={sectionId} />
}
