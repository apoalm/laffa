// Proves over real HTTP that phone_status reveals nothing through a call that the rate limit does not count.
// Needs a fresh local stack, and API_URL and ANON_KEY from `supabase status -o env`. Never prints the key.
import assert from 'node:assert/strict'

const { API_URL = '', ANON_KEY = '' } = process.env
const host = URL.parse(API_URL)?.hostname
if (host !== '127.0.0.1' && host !== 'localhost') throw new Error('API_URL must be a local address.')
if (!ANON_KEY) throw new Error('ANON_KEY is missing.')

const LIMIT = 60
const REGISTERED = '+201000000001'
const NEW = '+201099999999'

async function request(path, { method = 'POST', token, headers, body } = {}) {
  const response = await fetch(new URL(path, API_URL), {
    method,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token ?? ANON_KEY}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: method === 'GET' ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  })
  return { status: response.status, headers: [...response.headers], body: await response.text() }
}

function phoneStatus(phone, { ip, method = 'POST', query = {}, headers } = {}) {
  const params = new URLSearchParams(method === 'GET' ? { p_phone: phone, ...query } : query)
  return request(`/rest/v1/rpc/phone_status?${params}`, {
    method,
    headers: { ...headers, ...(ip && { 'cf-connecting-ip': ip }) },
    body: { p_phone: phone },
  })
}

function assertAnswer(response, status, message) {
  assert.deepEqual({ status: response.status, body: response.body }, { status, body: '' }, message)
}

// Everything the caller sees, apart from values that differ on every request.
function visible({ status, headers, body }) {
  return JSON.stringify([status, headers.filter(([name]) => !/^date$|request-id|latency/.test(name)), body])
}

let lastIp = 0
const nextIp = () => `198.51.100.${++lastIp}`

const isRefused = (response) => response.body.includes('"too_many_requests"')

/** Sends parallel calls from one ip that already made one, and tells how many the limit let through in total. */
async function countAllowed(send) {
  const responses = await Promise.all(Array.from({ length: LIMIT + 10 }, send))
  return 1 + responses.filter((response) => !isRefused(response)).length
}

// A real sign-up, so this also proves that the auth config, the trigger and the functions work together.
assertAnswer(await phoneStatus(REGISTERED), 202, 'a phone without an account is new')
const otp = await request('/auth/v1/otp', { body: { phone: REGISTERED } })
assert.equal(otp.status, 200, `sending the code: ${otp.body}`)
const verified = await request('/auth/v1/verify', { body: { type: 'sms', phone: REGISTERED, token: '123456' } })
assert.equal(verified.status, 200, 'the fixed code of a test number is accepted')
assertAnswer(await phoneStatus(REGISTERED), 202, 'an unfinished account is new')
const completed = await request('/rest/v1/rpc/complete_registration', {
  token: JSON.parse(verified.body).access_token,
  body: { p_full_name: 'HTTP Test', p_role: 'customer', p_locale: 'ar' },
})
assert.equal(completed.status, 200, `completing the registration: ${completed.body}`)
const { phone, status } = JSON.parse(completed.body)
assert.deepEqual({ phone, status }, { phone: REGISTERED, status: 'active' })
console.log('ok - signed up with a test number and completed the registration')

assertAnswer(await phoneStatus(REGISTERED), 200, 'a registered phone')
assertAnswer(await phoneStatus(NEW), 202, 'a new phone')
console.log('ok - 200 for a registered phone and 202 for a new one, with empty bodies')

const invalid = await phoneStatus('123')
assert.equal(invalid.status, 400)
assert.equal(JSON.parse(invalid.body).message, 'invalid_phone')
console.log('ok - invalid_phone for an invalid phone')

const ip = nextIp()
assertAnswer(await phoneStatus(REGISTERED, { ip }), 200, 'a call with an ip')
assert.equal(await countAllowed(() => phoneStatus(REGISTERED, { ip })), LIMIT, 'calls allowed from one ip')
console.log(`ok - ${LIMIT} calls allowed from one ip, although they came in parallel`)

// Expected statuses, for the registered phone and the new one.
const REFUSED = '400 and 400'
const ANSWERED = '200 and 202'

const attacks = {
  'cast': { expected: REFUSED, query: { select: 'pgrst_scalar::integer' } },
  'cast through a json path': { expected: REFUSED, query: { select: 'pgrst_scalar->>0::integer' } },
  'like filter that fails on new': { expected: ANSWERED, query: { 'pgrst_scalar->>0': 'like.ne\\' } },
  'like filter that fails on registered': { expected: ANSWERED, query: { 'pgrst_scalar->>0': 'like.registere\\' } },
  'single object': { expected: ANSWERED, headers: { Accept: 'application/vnd.pgrst.object+json' } },
  'rollback preference': { expected: ANSWERED, headers: { Prefer: 'tx=rollback' } },
  'exact count': { expected: ANSWERED, headers: { Prefer: 'count=exact' } },
  'exact count past the end': { expected: ANSWERED, query: { offset: '1' }, headers: { Prefer: 'count=exact' } },
  'GET': { expected: '405 and 405', method: 'GET' },
}

let failures = 0
for (const [name, { expected, ...options }] of Object.entries(attacks)) {
  const targets = [REGISTERED, NEW].map((target) => ({ target, ip: nextIp() }))
  const send = ({ target, ip }) => phoneStatus(target, { ...options, ip })
  const responses = await Promise.all(targets.map(send))
  const statuses = responses.map((response) => response.status).join(' and ')

  // Two equal gateway errors would prove nothing.
  if (statuses !== expected) {
    failures += 1
    console.log(`NOT OK - ${name}: expected ${expected}, got ${statuses}`)
    continue
  }
  if (visible(responses[0]) === visible(responses[1])) {
    console.log(`ok - ${name}: same response for both phones (${statuses})`)
    continue
  }
  // The answers differ, so both must use up the limit.
  const allowed = await Promise.all(targets.map((target) => countAllowed(() => send(target))))
  const counted = allowed.every((total) => total === LIMIT)
  if (!counted) failures += 1
  console.log(`${counted ? 'ok' : 'NOT OK'} - ${name}: answers (${statuses}), calls allowed ${allowed.join(' and ')}`)
}
assert.equal(failures, 0, 'attacks that are not counted, or have an unexpected status')
