import { createFileRoute } from '@tanstack/react-router'

import { TradeDetail } from '../../../features/admin/catalog/trade-form'

export const Route = createFileRoute('/_app/admin/trades/$tradeId')({ component: OneTrade })

function OneTrade() {
  const { tradeId } = Route.useParams()
  return <TradeDetail key={tradeId} id={tradeId} />
}
