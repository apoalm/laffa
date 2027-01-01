import { expect, test } from '@playwright/test'

import { type Call, createTestOrder, openStore, seedAdmin, seedCraftsman, seedCustomer, seedDriver } from './helpers'

// What many people do in the same moment. Each request has a transaction of its own here, which a pgTAP test cannot have:
// there a lock can only be seen, and here it has to hold.

const phones = (from: number, count: number) => Array.from({ length: count }, (_, index) => `+20110000${String(from + index).padStart(4, '0')}`)
const one = async <T>(call: Call, path: string) => ((await call('GET', path)) as T[])[0]!

/** Sends all of them at once. Returns the code of the error of each, or "done". */
const race = (requests: (() => Promise<unknown>)[]) =>
  Promise.all(requests.map((send) => send().then(() => 'done', (error: Error) => /"message":"(\w+)"/.exec(error.message)?.[1] ?? error.message)))
const sorted = (answers: string[]) => [...answers].sort()
/** One of them got it, and all the others were told the same. */
const onlyOne = (count: number, refusal: string) => sorted(['done', ...Array.from({ length: count - 1 }, () => refusal)])

/** A few at a time: a runner has two processors, and the accounts are not what is tested. */
async function inTurns<T, R>(list: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = []
  for (let start = 0; start < list.length; start += 5) results.push(...(await Promise.all(list.slice(start, start + 5).map(work))))
  return results
}

/** Everything that an order of one plate of kofta needs. `cash` is what is left to pay after the wallet and the coupon. */
async function wishOf(mine: Call, storeId: string, kofta: string, more: object = {}) {
  const option = await one<{ id: string }>(mine, `product_options?select=id&store_id=eq.${storeId}&name=eq.${encodeURIComponent('صغير')}`)
  const address = await one<{ id: string; zone_id: number }>(mine, 'customer_addresses?select=id,zone_id')
  const wish = { p_store_id: storeId, p_items: [{ product_id: kofta, option_ids: [option.id], pieces: 1 }], ...more }
  const quote = (await mine('POST', 'rpc/quote_order', { ...wish, p_zone_id: address.zone_id, p_use_wallet: true })) as { cash_due_cents: number; wallet_cents: number }
  return () =>
    mine('POST', 'rpc/place_order', {
      ...wish, p_request_id: crypto.randomUUID(), p_address_id: address.id, p_note: null, p_total_cents: quote.cash_due_cents, p_wallet_cents: quote.wallet_cents,
    })
}

test('twenty drivers accept one order at the same moment, and one gets it', async () => {
  test.setTimeout(120_000)
  const [merchant, customer, boss, ...drivers] = phones(600, 23) as [string, string, string, ...string[]]
  const { call } = await openStore(merchant, 'مشويات الزحمة')
  await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const admin = await seedAdmin(boss)
  const calls = await inTurns(drivers, async (phone) => {
    const driver = await seedDriver({ phone, name: 'محمود سيد', admin })
    await driver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
    return driver
  })
  const number = await createTestOrder(merchant, customer)
  const { id } = await one<{ id: string }>(call, `orders?select=id&number=eq.${number}`)
  await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })

  const answers = await race(calls.map((driver) => () => driver('POST', 'rpc/claim_order', { p_order_id: id })))
  expect(sorted(answers)).toEqual(onlyOne(20, 'order_taken'))
  // The one who was told so is the one who has it, and it is offered to nobody any more.
  const winner = calls[answers.indexOf('done')]!
  expect(await winner('GET', `orders?select=status&id=eq.${id}`)).toEqual([{ status: 'driver_assigned' }])
  expect(await admin('GET', `order_status_history?select=id&order_id=eq.${id}&to_status=eq.driver_assigned`)).toHaveLength(1)
  for (const driver of calls) expect(await driver('GET', `order_offers?select=order_id&order_id=eq.${id}`)).toEqual([])
})

test('a balance pays one of three orders that are sent at the same moment', async () => {
  const [merchant, customer, boss] = phones(630, 3) as [string, string, string]
  const { storeId, kofta } = await openStore(merchant, 'مشويات الرصيد')
  const mine = await seedCustomer({ phone: customer, name: 'كريم عادل' })
  const admin = await seedAdmin(boss)
  const { id } = await one<{ id: string }>(mine, `profiles?select=id&phone=eq.${encodeURIComponent(customer)}`)
  await admin('POST', 'rpc/adjust_wallet', { p_request_id: crypto.randomUUID(), p_profile_id: id, p_amount_cents: 10_000, p_reason: 'هدية' })

  const place = await wishOf(mine, storeId, kofta)
  const answers = await race([place, place, place])
  // The others meet an empty wallet, and so another total than the one they agreed to.
  expect(sorted(answers)).toEqual(onlyOne(3, 'price_changed'))
  const entries = (await mine('GET', 'wallet_entries?select=amount_cents')) as { amount_cents: number }[]
  expect(entries.map((entry) => entry.amount_cents).sort((a, b) => a - b)).toEqual([-10_000, 10_000])
  expect(await mine('GET', 'orders?select=id')).toHaveLength(1)
})

test('the last use of a coupon goes to one of five customers', async () => {
  test.setTimeout(90_000)
  const [merchant, boss, ...customers] = phones(640, 7) as [string, string, ...string[]]
  const { storeId, kofta } = await openStore(merchant, 'مشويات الكوبون')
  const admin = await seedAdmin(boss)
  const code = `LAST${test.info().retry}`
  const coupon = ((await admin('POST', 'coupons', {
    code, discount_type: 'percent', percent: 20, max_discount_cents: 4000, min_order_cents: 1000, starts_at: '2020-01-01T00:00:00Z', ends_at: '2099-12-31T22:00:00Z', max_uses: 1, max_uses_per_customer: 1,
  })) as { id: number }[])[0]!
  const places = await inTurns(customers, async (phone) => wishOf(await seedCustomer({ phone, name: 'منى أحمد' }), storeId, kofta, { p_coupon_code: code }))

  const answers = await race(places)
  expect(answers.filter((answer) => answer === 'done'), answers.join()).toHaveLength(1)
  // Nobody pays a price that they were not shown.
  expect(new Set(answers.filter((answer) => answer !== 'done')).size, answers.join()).toBe(1)
  expect(await admin('GET', `order_payments?select=order_id&coupon_id=eq.${coupon.id}`)).toHaveLength(1)
})

test('ten craftsmen accept one request at the same moment, and one gets it', async () => {
  test.setTimeout(120_000)
  const [customer, boss, ...craftsmen] = phones(650, 12) as [string, string, ...string[]]
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const admin = await seedAdmin(boss)
  const calls = await inTurns(craftsmen, async (phone) => {
    const { call } = await seedCraftsman({ phone, name: 'محمد عبد الرحيم', admin, trades: ['satellite'] })
    await call('PATCH', 'craftsmen?is_available=eq.false', { is_available: true })
    return call
  })
  const address = await one<{ id: string }>(mine, 'customer_addresses?select=id')
  const trade = await one<{ id: number }>(mine, 'trades?select=id&slug=eq.satellite')
  const id = (await mine('POST', 'rpc/request_service', {
    p_attempt_id: crypto.randomUUID(), p_trade_id: trade.id, p_description: 'الدش مبيجيبش إشارة', p_address_id: address.id, p_timing: 'now', p_photos: [],
  })) as string

  const answers = await race(calls.map((call) => () => call('POST', 'rpc/claim_service', { p_id: id })))
  expect(sorted(answers)).toEqual(onlyOne(10, 'request_taken'))
  const winner = calls[answers.indexOf('done')]!
  expect(await winner('GET', `service_requests?select=status&id=eq.${id}`)).toEqual([{ status: 'accepted' }])
  expect(await admin('GET', `service_request_status_history?select=id&request_id=eq.${id}&to_status=eq.accepted`)).toHaveLength(1)
})
