import { z } from 'zod'

import type { SignUpRole } from '../access'
import { code, id, servicePhone, text } from './fields'

export type PartnerRole = Exclude<SignUpRole, 'customer'>

const photo = () => z.string(code('photos_missing')).min(1, code('photos_missing'))

const centerId = id('center_not_available')
const photos = { frontPath: photo(), backPath: photo(), selfiePath: photo() }

const schemas = {
  merchant: z.object({
    centerId,
    sectionId: id('section_not_available'),
    zoneId: id('zone_not_available'),
    storeName: text(2, 80, 'store_name_invalid'),
    storePhone: servicePhone,
    storeAddress: text(3, 200, 'store_address_invalid'),
  }),
  driver: z.object({ centerId, ...photos }),
  craftsman: z.object({
    centerId,
    tradeIds: z.array(z.number(), code('trades_missing')).min(1, code('trades_missing')),
    ...photos,
    // The same photo as the selfie, in the public place where customers see it.
    photoPath: photo(),
  }),
} satisfies Record<PartnerRole, z.ZodType>

/** What a partner sends for approval. submit_partner_application checks all of it again. */
export type Application = { centerId: number } & Partial<
  z.output<(typeof schemas)['merchant']> & z.output<(typeof schemas)['craftsman']>
>

export const applicationSchema = (role: PartnerRole): z.ZodType<Application, Partial<Application>> => schemas[role]
