import { createFileRoute, redirect } from '@tanstack/react-router'

/** The orders are what a driver keeps open. */
export const Route = createFileRoute('/_app/driver/')({
  beforeLoad: () => {
    throw redirect({ to: '/driver/orders', replace: true })
  },
})
