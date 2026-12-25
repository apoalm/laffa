import { describe, expect, it } from 'vitest'

import { applicationSchema } from './application'

const store = {
  centerId: 1, sectionId: 2, zoneId: 3, storeName: ' مشويات ', storePhone: '٠٨٨ ٢٣٤ ٥٦٧٨', storeAddress: ' شارع الجيش ',
}
const photos = { frontPath: 'id_card/1.webp', backPath: 'id_card/2.webp', selfiePath: 'selfie/1.webp' }

/** The code of each wrong field. */
function errors(role: Parameters<typeof applicationSchema>[0], values: object) {
  const { error } = applicationSchema(role).safeParse(values)
  return Object.fromEntries(error?.issues.map((issue) => [issue.path[0], issue.message]) ?? [])
}

describe('applicationSchema', () => {
  it('cleans what a merchant typed', () => {
    expect(applicationSchema('merchant').parse(store)).toEqual({
      ...store, storeName: 'مشويات', storePhone: '0882345678', storeAddress: 'شارع الجيش',
    })
  })

  it('names what is wrong with a store', () => {
    expect(errors('merchant', {})).toEqual({
      centerId: 'center_not_available', sectionId: 'section_not_available', zoneId: 'zone_not_available',
      storeName: 'store_name_invalid', storePhone: 'store_phone_invalid', storeAddress: 'store_address_invalid',
    })
    expect(errors('merchant', { ...store, storeName: 'أ', storePhone: '12', storeAddress: 'أب' })).toEqual({
      storeName: 'store_name_invalid', storePhone: 'store_phone_invalid', storeAddress: 'store_address_invalid',
    })
    expect(errors('merchant', { ...store, storeName: 'a'.repeat(81), storeAddress: 'a'.repeat(201) })).toEqual({
      storeName: 'store_name_invalid', storeAddress: 'store_address_invalid',
    })
  })

  it('takes a phone number that was pasted with invisible marks', () => {
    const pasted = applicationSchema('merchant').parse({ ...store, storePhone: '\u200E(088) 234\u00A05678\u202C' })
    expect(pasted.storePhone).toBe('0882345678')
  })

  it('asks a driver for a center and three photos, and nothing else', () => {
    expect(applicationSchema('driver').parse({ ...store, ...photos })).toEqual({ centerId: 1, ...photos })
    expect(errors('driver', { centerId: 1, frontPath: 'id_card/1.webp' })).toEqual({
      backPath: 'photos_missing', selfiePath: 'photos_missing',
    })
  })

  it('asks a craftsman for a trade and the public photo too', () => {
    const craftsman = { centerId: 1, tradeIds: [4, 5], ...photos, photoPath: 'craftsman_photo/1.webp' }
    expect(applicationSchema('craftsman').parse(craftsman)).toEqual(craftsman)
    expect(errors('craftsman', { ...craftsman, tradeIds: [], photoPath: undefined })).toEqual({
      tradeIds: 'trades_missing', photoPath: 'photos_missing',
    })
  })
})
