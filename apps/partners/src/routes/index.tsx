import { createFileRoute } from '@tanstack/react-router'

import { guard } from '../lib/guard'

/** Has nothing of its own: the guard sends everybody on. */
export const Route = createFileRoute('/')({ beforeLoad: guard })
