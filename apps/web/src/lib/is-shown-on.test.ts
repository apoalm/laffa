import { expect, it } from 'vitest'

import { tagOf } from '../../../../supabase/functions/send-push/routes'
import { isShownOn } from './is-shown-on'

const ORDER = '00000000-0000-4000-8000-000000000001'
const OTHER = '00000000-0000-4000-8000-000000000002'
/** As send-push names it. */
const tag = (kind: string, id: string | null = ORDER) => tagOf({ kind, role: 'customer', subject_id: id, details: {} })

it.each(['order_accepted', 'order_on_way', 'order_cancelled', 'rx_quote', 'rx_reply', 'rx_rejected', 'job_accepted', 'job_price', 'job_again'])('knows %s on the page of that order, which changes by itself', (kind) => {
  expect(isShownOn(`/orders/${ORDER}`, tag(kind))).toBe(true)
})

it.each([
  ['the page of another order', `/orders/${OTHER}`, 'rx_quote'], ['the list of orders', '/orders', 'rx_quote'], ['the stores', '/', 'rx_quote'], ['a page under that order', `/orders/${ORDER}/problem`, 'rx_quote'],
  ['the page of the order, which does not read the answer to a complaint again', `/orders/${ORDER}`, 'complaint_answered'], ['the wallet, which does not read itself again', '/account/wallet', 'reward'],
])('does not know it on %s', (_, path, kind) => {
  expect(isShownOn(path, tag(kind))).toBe(false)
})

it('knows nothing of a message without a tag', () => {
  for (const nothing of [undefined, null, '', 'order-', 'order-undefined']) for (const path of ['/orders', '/orders/', '/']) expect(isShownOn(path, nothing)).toBe(false)
})
