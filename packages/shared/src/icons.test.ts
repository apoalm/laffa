import { expect, it } from 'vitest'

import referenceData from '../../../supabase/migrations/20261224072300_reference_data.sql?raw'
import { ICON_NAMES, isIconName } from './icons'

it('offers 60 icons, each once', () => {
  expect(ICON_NAMES).toHaveLength(60)
  expect(new Set(ICON_NAMES).size).toBe(60)
})

it('has every icon that the database starts with', () => {
  const trades = referenceData.slice(referenceData.indexOf('insert into public.trades'))
  const used = [
    ...referenceData.matchAll(/'(?:yellow|orange|purple|teal)', '([a-z0-9-]+)'/g),
    ...trades.matchAll(/\('[a-z-]+', '[^']+', '[^']+', '([a-z0-9-]+)', \d+\)/g),
  ].map(([, name]) => name)
  expect(used).toHaveLength(18)
  expect(used.filter((name) => !isIconName(name))).toEqual([])
})
