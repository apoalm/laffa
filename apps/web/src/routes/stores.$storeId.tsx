import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

export const Route = createFileRoute('/stores/$storeId')({
  // The item whose choices are open.
  validateSearch: z.object({ item: z.string().optional().catch(undefined) }),
})
