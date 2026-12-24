import { createFileRoute } from '@tanstack/react-router'

import { guard } from '../../lib/guard'

/** Guards every page of the four areas, so a new page in here needs no guard of its own. */
export const Route = createFileRoute('/_app')({ beforeLoad: guard })
