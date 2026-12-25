import { describe, expect, it, test } from 'vitest'

import { formatPercent, kilosText, parseCount, parsePercent, parsePrice, priceText } from './amounts'

describe('parsePrice', () => {
  test.each([
    ['15', 1500],
    ['15.5', 1550],
    ['١٥٫٥', 1550],
    [' 1,000 ', 100000],
    ['1,234,567.89', 123456789],
    ['0', 0],
    ['0.29', 29],
  ])('reads %s as %d piasters', (text, cents) => expect(parsePrice(text)).toBe(cents))

  // "15,5" is how some people write 15.5, and must never become 155.
  test.each(['', ' ', '-5', '15.555', 'abc', '15,5', '1,00', '1.5.5', '.5', '30000000'])('refuses "%s"', (text) =>
    expect(parsePrice(text)).toBeNull(),
  )
})

it('writes a price the way a person would type it', () => {
  expect([1500, 1550, 0, 100000].map(priceText)).toEqual(['15', '15.50', '0', '1000'])
  for (const cents of [0, 5, 1550, 123456]) expect(parsePrice(priceText(cents))).toBe(cents)
})

describe('percentages', () => {
  test.each([['12.5', 1250], ['10', 1000], ['٠', 0], ['100', 10000], ['0.29', 29]])('reads %s as %d', (text, bps) =>
    expect(parsePercent(text)).toBe(bps),
  )
  test.each(['', '100.01', '-1', '12.555', '10%'])('refuses "%s"', (text) => expect(parsePercent(text)).toBeNull())
  it('writes them without useless zeros', () => {
    expect([1000, 1250, 1255, 0].map(formatPercent)).toEqual(['10', '12.5', '12.55', '0'])
  })
})

describe('parseCount', () => {
  test.each([['10', 10], [' ١٠ ', 10], ['0', 0]])('reads %s', (text, count) => expect(parseCount(text)).toBe(count))
  test.each(['', '1.5', '-1', '1e3', '32768'])('refuses "%s"', (text) => expect(parseCount(text)).toBeNull())
})

test.each([[250, '¼'], [500, '½'], [750, '¾'], [1000, '1'], [1250, '1¼'], [2500, '2½'], [12750, '12¾']])('%i grams are %s of a kilo', (grams, text) =>
  expect(kilosText(grams)).toBe(text))
