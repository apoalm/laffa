import { z } from 'zod'

import { createTabDraft } from '../../lib/tab-draft'
import type { AddressText } from './address-form'

export const addressDraft = createTabDraft<AddressText>(
  'laffa-address',
  z.object({
    label: z.string(),
    zoneId: z.number().nullable(),
    street: z.string(),
    landmark: z.string(),
    floor: z.string(),
    phone: z.string(),
    location: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  }),
)
