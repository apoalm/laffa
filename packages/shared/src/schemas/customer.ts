import { z } from 'zod'

import { phoneSchema } from './auth'
import { id, optional, text } from './fields'

// The forms of a customer. Texts of the fields go in, and what the database stores comes out.

/** About ten centimeters, and as many digits as the database keeps. */
const degrees = (limit: number) => z.number().min(-limit).max(limit).transform((value) => Math.round(value * 1e6) / 1e6)

export const addressSchema = z
  .object({
    label: text(1, 40, 'address_label_invalid'),
    zoneId: id('zone_not_available'),
    street: text(3, 200, 'street_invalid'),
    landmark: optional(text(1, 200, 'text_too_long')),
    floor: optional(text(1, 100, 'text_too_long')),
    phone: phoneSchema,
    /** Only if the customer shared it. */
    location: z.object({ latitude: degrees(90), longitude: degrees(180) }).nullable(),
  })
  .transform((address) => ({
    label: address.label,
    zone_id: address.zoneId,
    street: address.street,
    landmark: address.landmark,
    floor: address.floor,
    phone: address.phone,
    latitude: address.location?.latitude ?? null,
    longitude: address.location?.longitude ?? null,
  }))

export type AddressValues = z.output<typeof addressSchema>
