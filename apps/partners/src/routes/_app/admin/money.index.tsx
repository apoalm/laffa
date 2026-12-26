import { createFileRoute, redirect } from '@tanstack/react-router'

/** Somebody waits for an answer to a transfer. */
export const Route = createFileRoute('/_app/admin/money/')({
  beforeLoad: () => {
    throw redirect({ to: '/admin/money/topups', replace: true })
  },
})
