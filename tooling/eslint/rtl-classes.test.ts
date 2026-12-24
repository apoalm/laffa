import { describe, expect, test } from 'vitest'

import { isRestricted } from './rtl-classes.js'

const banned = [
  'ml-2',
  '-mr-4',
  'md:pl-3',
  'left-0',
  'hover:right-2',
  'text-left',
  'rounded-l-xl',
  'rounded-tr-lg',
  'border-r',
  'border-l-2',
  'float-right',
  '!ml-2',
  'text-left!',
  'md:!pl-3',
  'border-r!',
  '!-mr-4',
]

const allowed = [
  'ms-2',
  'pe-4',
  'start-0',
  'text-start',
  'rounded-s-xl',
  'rounded-t-3xl',
  'border-red-600',
  'inset-x-0',
  'place-items-center',
  'slide-in-from-left-2',
  '!ms-2',
  'text-start!',
]

describe('isRestricted', () => {
  test.each(banned)('bans %s', (c) => expect(isRestricted(c)).toBe(true))
  test.each(allowed)('allows %s', (c) => expect(isRestricted(c)).toBe(false))
})
