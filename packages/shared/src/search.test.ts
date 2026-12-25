import { expect, it, test } from 'vitest'

import { normalizeSearch } from './search'

// The first case is the one of supabase/tests/11_stores.test.sql.
test.each([
  ['أَحْمَد إلى المكتبـــة KFC', 'احمد الي المكتبه kfc'],
  ['كفتة', 'كفته'],
  ['آيس كريم ٱ', 'ايس كريم ا'],
])('%s is searched as %s', (text, expected) => expect(normalizeSearch(text)).toBe(expected))

it('finds a word however it is written', () => expect(normalizeSearch('كفتة مشويّة')).toContain(normalizeSearch('مشويه')))
