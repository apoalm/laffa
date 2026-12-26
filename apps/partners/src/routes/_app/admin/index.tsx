import { createFileRoute, redirect } from '@tanstack/react-router'

/** The orders are what cannot wait. */
export const Route = createFileRoute('/_app/admin/')({
  beforeLoad: () => {
    throw redirect({ to: '/admin/orders', replace: true })
  },
})
