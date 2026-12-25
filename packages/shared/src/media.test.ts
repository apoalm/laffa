import { expect, it } from 'vitest'

import { publicImageUrl } from './media'

it('makes the link of a public image from its path', () => {
  expect(publicImageUrl('laffa-public.b-cdn.net', 'banner_image/1.webp')).toBe(
    'https://laffa-public.b-cdn.net/banner_image/1.webp',
  )
})
