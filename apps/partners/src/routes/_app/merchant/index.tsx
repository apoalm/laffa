import { createFileRoute, redirect } from '@tanstack/react-router'

/** The orders are what a merchant keeps open. */
export const Route = createFileRoute('/_app/merchant/')({
  beforeLoad: () => {
    throw redirect({ to: '/merchant/orders', replace: true })
  },
})
