import { createFileRoute, redirect } from '@tanstack/react-router'

/** The requests are what a craftsman keeps open. */
export const Route = createFileRoute('/_app/craftsman/')({
  beforeLoad: () => {
    throw redirect({ to: '/craftsman/requests', replace: true })
  },
})
