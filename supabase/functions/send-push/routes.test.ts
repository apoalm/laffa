import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { pathOf, tagOf } from './routes.ts'

const ID = '00000000-0000-4000-8000-000000000001'
const push = (kind: string, role: string, details = {}) => ({ kind, role, subject_id: ID, details })

/** The pages of a site, such as "/merchant/orders/$orderId", and "/driver/wallet/" for one with pages under it. */
const pagesOf = (app: string) => [...readFileSync(new URL(`../../../apps/${app}/src/routeTree.gen.ts`, import.meta.url), 'utf8').matchAll(/fullPath: '([^']+)'/g)].map(([, path]) => path!)
const PAGES = { web: pagesOf('web'), partners: pagesOf('partners') }

// docs/superpowers/plans/2027-01-01-phase-10-texts.md
const PATHS: [role: string, path: string, ...kinds: string[]][] = [
  ['merchant', `/merchant/orders/${ID}?tab=new`, 'order_new', 'rx_new'],
  ['merchant', `/merchant/orders/${ID}`, 'rx_message'],
  ['merchant', `/merchant/orders/${ID}?tab=active`, 'rx_accepted'],
  ['merchant', `/merchant/orders/${ID}?tab=done`, 'order_called_off'],
  ['driver', '/driver/orders?tab=offers', 'order_offer'],
  ['driver', `/driver/orders/${ID}?tab=mine`, 'order_given'],
  ['driver', '/driver/orders?tab=mine', 'order_gone'],
  ['craftsman', '/craftsman/requests?tab=available', 'job_offer'],
  ['craftsman', `/craftsman/requests/${ID}?tab=mine`, 'job_given', 'price_agreed'],
  ['craftsman', `/craftsman/requests/${ID}?tab=done`, 'price_declined'],
  ['craftsman', '/craftsman/requests?tab=mine', 'job_gone'],
  ['craftsman', '/craftsman/wallet', 'subscription_ending', 'subscription_short', 'subscription_stopped', 'topup_approved', 'topup_rejected'],
  ['driver', '/driver/wallet', 'topup_approved', 'topup_rejected'],
  ['merchant', '/merchant/store/wallet', 'topup_approved', 'topup_rejected'],
  ['customer', `/orders/${ID}`, 'order_accepted', 'order_rejected', 'order_on_way', 'order_delivered', 'order_failed', 'order_cancelled', 'rx_quote', 'rx_reply', 'rx_rejected',
    'job_accepted', 'job_price', 'job_again', 'job_cancelled', 'complaint_answered'],
  ['customer', '/account/wallet', 'reward'],
  ['driver', `/driver/orders/${ID}`, 'complaint_answered'],
  ['craftsman', `/craftsman/requests/${ID}?tab=done`, 'complaint_answered'],
  ['driver', '/', 'account_approved', 'account_rejected'],
  ['admin', `/admin/orders/${ID}`, 'stuck_answer', 'stuck_driver', 'stuck_craftsman', 'stuck_time'],
]

describe('pathOf', () => {
  it.each(PATHS)('%s: %s', (role, path, ...kinds) => {
    for (const kind of kinds) expect(pathOf(push(kind, role)), kind).toBe(path)
    const pages = PAGES[role === 'customer' ? 'web' : 'partners']
    const page = new URL(path, 'https://laffa.test').pathname
    expect(pages.some((one) => new RegExp(`^${one.replace(/(?<=.)\/$/, '').replace(/\$\w+/g, '[^/]+')}$`).test(page)), `${page} is a page`).toBe(true)
  })

  it('leads every kind somewhere', async () => {
    const { default: ar } = await import('./ar.json')
    expect([...new Set(PATHS.flatMap(([, , ...kinds]) => kinds))].sort()).toEqual(Object.keys(ar.kinds).sort())
  })

  it('goes home for something that it does not know, or that has no order', () => {
    expect(pathOf(push('something_new', 'driver'))).toBe('/')
    expect(pathOf({ kind: 'order_new', role: 'merchant', subject_id: null, details: {} })).toBe('/')
  })
})

describe('tagOf', () => {
  it('lets the newest word about an order take the place of the last one', () => {
    for (const kind of ['order_accepted', 'order_on_way', 'order_delivered', 'rx_quote', 'rx_reply', 'job_price', 'job_again']) expect(tagOf(push(kind, 'customer')), kind).toBe(`order-${ID}`)
  })

  it('keeps apart what is not about the same thing', () => {
    const tags = ['order_offer', 'order_given', 'topup_approved', 'reward', 'complaint_answered', 'account_approved', 'subscription_ending', 'stuck_answer'].map((kind) => tagOf(push(kind, 'driver')))
    expect(new Set(tags).size).toBe(tags.length)
  })
})
