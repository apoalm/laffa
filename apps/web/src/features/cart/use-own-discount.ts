import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { getRouteApi } from '@tanstack/react-router'
import { useEffect } from 'react'

import { cartActions } from './cart-store'

const root = getRouteApi('__root__')

/** The cart stays on the device, but nobody finds the coupon of somebody else in it. */
export function useOwnDiscount() {
  // Missing only if the page data itself failed to load.
  const userId = root.useRouteContext({
    select: ({ bootstrap }) => (!bootstrap || isAccountUnknown(bootstrap) ? undefined : (bootstrap.profile?.id ?? null)),
  })
  useEffect(() => {
    if (userId !== undefined) cartActions.belongTo(userId)
  }, [userId])
}
