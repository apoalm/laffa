import { createFileRoute } from '@tanstack/react-router'

import { ItemDetail } from '../../../features/merchant/items/item-form'

export const Route = createFileRoute('/_app/merchant/items/$productId')({ component: OneItem })

function OneItem() {
  const { productId } = Route.useParams()
  return <ItemDetail key={productId} id={productId} filter={Route.useSearch()} />
}
