import { describe, expect, it } from 'vitest'

import { addressSchema } from './customer'

const address = {
  label: ' البيت ', zoneId: 3, street: 'شارع الجيش بيت 14', landmark: '  ', floor: 'الدور التالت', phone: '٠١٠ ١٢٣٤ ٥٦٧٨',
  location: { latitude: 27.4412345678, longitude: 30.8198765432 },
}
const errorsOf = (value: unknown) => {
  const result = addressSchema.safeParse(value)
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]))
}

describe('addressSchema', () => {
  it('gives what the table takes', () => {
    expect(addressSchema.parse(address)).toEqual({
      label: 'البيت', zone_id: 3, street: 'شارع الجيش بيت 14', landmark: null, floor: 'الدور التالت', phone: '+201012345678',
      latitude: 27.441235, longitude: 30.819877,
    })
  })

  it('does without a location', () => {
    expect(addressSchema.parse({ ...address, location: null })).toMatchObject({ latitude: null, longitude: null })
  })

  it('names what is wrong', () => {
    expect(errorsOf({ ...address, label: ' ', zoneId: undefined, street: 'ش', phone: '123' })).toEqual({
      label: 'address_label_invalid', zoneId: 'zone_not_available', street: 'street_invalid', phone: 'invalid_phone',
    })
    expect(errorsOf({ ...address, label: 'ا'.repeat(41), street: 'ا'.repeat(201), landmark: 'ا'.repeat(201), floor: 'ا'.repeat(101) })).toEqual({
      label: 'address_label_invalid', street: 'street_invalid', landmark: 'text_too_long', floor: 'text_too_long',
    })
  })
})
