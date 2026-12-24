import { describe, expect, test } from 'vitest'

import { cn } from './utils'

describe('cn', () => {
  test('keeps a text size next to a text color', () => {
    expect(cn('text-h3', 'text-primary')).toBe('text-h3 text-primary')
  })

  test.each([
    ['text-h3', 'text-body'],
    ['text-hint', 'text-wordmark'],
    ['shadow-sm', 'shadow-sheet'],
    ['rounded-xl', 'rounded-dialog'],
    ['max-w-full', 'max-w-phone'],
  ])('the last of %s and %s wins', (first, last) => {
    expect(cn(first, last)).toBe(last)
  })

  test('joins conditional classes', () => {
    expect(cn('p-4', false, undefined, ['gap-2'], { 'w-full': true })).toBe('p-4 gap-2 w-full')
  })
})
