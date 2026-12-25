import { describe, expect, it, test } from 'vitest'

import { findMatch, normalizeSearch } from './search'

// The first case is the one of supabase/tests/11_stores.test.sql.
test.each([
  ['أَحْمَد إلى المكتبـــة KFC', 'احمد الي المكتبه kfc'],
  ['كفتة', 'كفته'],
  ['آيس كريم ٱ', 'ايس كريم ا'],
])('%s is searched as %s', (text, expected) => expect(normalizeSearch(text)).toBe(expected))

it('finds a word however it is written', () => expect(normalizeSearch('كفتة مشويّة')).toContain(normalizeSearch('مشويه')))

describe('findMatch', () => {
  test.each([
    ['كشري التحرير', 'كشري', 'كشري'],
    ['كُشَري كبير', 'كشري', 'كُشَري'],
    ['حواوشي بالكفتة', 'كفته', 'كفتة'],
    ['Koshary El Tahrir', 'el', 'El'],
    ['سمك مشوي', 'كشري', null],
    ['سمك', '', null],
  ])('%s, %s', (text, query, found) => {
    const match = findMatch(text, query)
    expect(match && text.slice(...match)).toBe(found)
  })
})
