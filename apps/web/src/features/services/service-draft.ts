import { PERIODS } from '@laffa/shared'
import { z } from 'zod'

import { createTabDraft } from '../../lib/tab-draft'

const valuesSchema = z.object({
  description: z.string(),
  /** The paths of those that were uploaded. */
  photos: z.array(z.string()),
  /** The choice as useCheckout has it. */
  address: z.string().nullable(),
  timing: z.enum(['now', 'scheduled']).nullable(),
  day: z.string().nullable(),
  period: z.enum(PERIODS).nullable(),
})
export type ServiceText = z.infer<typeof valuesSchema>

/** What somebody wrote about their problem. The trade is in the link. */
export const serviceDraft = createTabDraft('laffa-service', valuesSchema)

/** The request that was sent last without an answer: the same content again is not another one. */
export const attemptDraft = createTabDraft('laffa-service-attempt', z.object({ content: z.string(), id: z.string() }))

export const SERVICE_DRAFTS = [serviceDraft, attemptDraft]
export const EMPTY_SERVICE: ServiceText = { description: '', photos: [], address: null, timing: null, day: null, period: null }
