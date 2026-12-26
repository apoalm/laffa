import { createFileRoute } from '@tanstack/react-router'

import { TopupReview } from '../../../features/admin/money/topup-review'

export const Route = createFileRoute('/_app/admin/money/topups/$topupId')({ component: OpenTopup })

function OpenTopup() {
  const { topupId } = Route.useParams()
  return <TopupReview key={topupId} id={topupId} />
}
