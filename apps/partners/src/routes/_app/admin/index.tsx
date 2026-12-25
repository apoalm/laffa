import { createFileRoute, redirect } from '@tanstack/react-router'

/** The registrations are what an admin comes for. */
export const Route = createFileRoute('/_app/admin/')({
  beforeLoad: () => {
    throw redirect({ to: '/admin/partners', replace: true })
  },
})
