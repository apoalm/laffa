import { expect, it } from 'vitest'

import { pageTitle } from './head'

it('titles a page in the language of the visitor', () => {
  expect(pageTitle('ar', (t) => t('account.title'))).toEqual({ meta: [{ title: 'حسابي | لفه' }] })
  expect(pageTitle('en', (t) => t('account.title'))).toEqual({ meta: [{ title: 'Account | Laffa' }] })
})
