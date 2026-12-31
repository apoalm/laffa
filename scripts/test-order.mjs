// Orders for trying out the dashboard of a merchant, before customers can order, and the end of a subscription:
//   pnpm order:test new <merchant phone> <customer phone>
//   pnpm order:test move <number> <status> [driver phone]
//   pnpm order:test month <merchant phone>
//   pnpm order:test subscription <craftsman phone> <days>
// It needs the functions of supabase/test-orders.sql, test-months.sql and test-crafts.sql, so it cannot work on laffa-prod.
// Reads SUPABASE_URL and SUPABASE_SECRET_KEY from .env.admin. Never print the key.

const PHONE = /^\+201[0125]\d{8}$/
const STATUSES = ['accepted', 'driver_assigned', 'picked_up', 'delivered', 'rejected', 'cancelled', 'failed']
const USAGE = `Usage:
  pnpm order:test new +201XXXXXXXXX +201XXXXXXXXX        (the merchant, then the customer)
  pnpm order:test move 1042 driver_assigned +201XXXXXXXXX (the driver, for the first step only)
  pnpm order:test month +201XXXXXXXXX                     (moves this month of the store a month back, and issues its statement)
  pnpm order:test subscription +201XXXXXXXXX 3            (the subscription of the craftsman ends in 3 days. 0 renews it now, or stops it)
  Statuses: ${STATUSES.join(', ')}`

const DATABASE_ERRORS = {
  store_not_found: 'No store belongs to this phone number.',
  customer_not_found: 'No registered account has the phone number of the customer.',
  driver_not_found: 'No driver has this phone number.',
  store_has_no_items: 'The store has no available items.',
  order_not_found: 'No order has this number.',
  craftsman_not_found: 'No approved craftsman has this phone number.',
  days_invalid: 'The days must be between 0 and 365.',
  month_is_paid: 'This craftsman paid for a month today already. Try again tomorrow, or with some days.',
  month_is_closed: 'The last month of this store has a statement already. Its orders would never be charged.',
  invalid_status_transition: 'An order cannot go to this status from where it is.',
}

function readCall() {
  const [command, first = '', second = '', third] = process.argv.slice(2)
  if (command === 'new' && PHONE.test(first) && PHONE.test(second)) {
    return { name: 'create_test_order', body: { p_merchant_phone: first, p_customer_phone: second } }
  }
  if (command === 'move' && /^\d+$/.test(first) && STATUSES.includes(second) && (third === undefined || PHONE.test(third))) {
    return { name: 'move_test_order', body: { p_number: Number(first), p_status: second, p_driver_phone: third } }
  }
  if (command === 'month' && PHONE.test(first)) return { name: 'close_test_month', body: { p_merchant_phone: first } }
  if (command === 'subscription' && PHONE.test(first) && /^\d{1,3}$/.test(second)) {
    return { name: 'end_test_subscription', body: { p_craftsman_phone: first, p_days: Number(second) } }
  }
  throw new Error(USAGE)
}

function readProject() {
  const url = URL.parse(process.env.SUPABASE_URL ?? '')
  // The key must not cross a network in the clear. A local stack has no https.
  const isLocal = url?.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)
  if (url?.protocol !== 'https:' && !isLocal) throw new Error('SUPABASE_URL in .env.admin must be the https URL of the project.')
  const key = process.env.SUPABASE_SECRET_KEY ?? ''
  // Checked here because fetch repeats an invalid header value in its error message.
  if (!/^sb_secret_[\w-]+$/.test(key)) throw new Error('SUPABASE_SECRET_KEY in .env.admin must be a secret key (sb_secret_...).')
  return { url, key }
}

try {
  const { name, body } = readCall()
  const { url, key } = readProject()
  const response = await fetch(new URL(`/rest/v1/rpc/${name}`, url), {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    // A redirect would send the key to another host.
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new Error(`Could not reach ${url.host}: ${error.cause?.code ?? error.name}`)
  })
  const text = await response.text()
  if (!response.ok) {
    const message = JSON.parse(text || '{}').message
    throw new Error(DATABASE_ERRORS[message] ?? `HTTP ${response.status}: ${message ?? 'no details'}`)
  }
  console.log(
    {
      create_test_order: `Order ${text} is waiting for the merchant.`,
      move_test_order: `Order ${body.p_number} is now ${body.p_status}.`,
      close_test_month: `Statements issued: ${text}.`,
      end_test_subscription: `The subscription of ${body.p_craftsman_phone} is ${text.replaceAll('"', '')}${body.p_days > 0 ? `, and ends in ${body.p_days} days` : ''}.`,
    }[name],
  )
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
