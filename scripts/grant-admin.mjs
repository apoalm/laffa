// Makes a registered account an active admin: pnpm admin:grant +201XXXXXXXXX
// Reads SUPABASE_URL and SUPABASE_SECRET_KEY from .env.admin. Never print the key.

const DATABASE_ERRORS = {
  invalid_phone: 'The database rejected the phone number.',
  profile_not_found: 'No account has this phone number. Register it in the app first.',
  registration_incomplete: 'This account has not finished registration. Finish it in the app first.',
}

function readInput() {
  const args = process.argv.slice(2)
  const [phone] = args
  if (args.length !== 1 || !/^\+201[0125]\d{8}$/.test(phone)) {
    throw new Error('Usage: pnpm admin:grant +201XXXXXXXXX')
  }

  const url = URL.parse(process.env.SUPABASE_URL ?? '')
  // The key must not cross a network in the clear. A local stack has no https.
  const isLocal = url?.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)
  if (url?.protocol !== 'https:' && !isLocal) {
    throw new Error('SUPABASE_URL in .env.admin must be the https URL of the project.')
  }

  const key = process.env.SUPABASE_SECRET_KEY ?? ''
  // Checked here because fetch repeats an invalid header value in its error message.
  if (!/^sb_secret_[\w-]+$/.test(key)) {
    throw new Error('SUPABASE_SECRET_KEY in .env.admin must be a secret key (sb_secret_...).')
  }

  return { phone, url, key }
}

async function grantAdmin({ phone, url, key }) {
  const response = await fetch(new URL('/rest/v1/rpc/grant_admin', url), {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_phone: phone }),
    // A redirect would send the key to another host.
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    throw new Error(`Could not reach ${url.host}: ${error.cause?.code ?? error.name}`)
  })
  if (response.ok) return

  const body = await response.json().catch(() => null)
  throw new Error(DATABASE_ERRORS[body?.message] ?? `HTTP ${response.status}: ${body?.message ?? 'no details'}`)
}

try {
  const input = readInput()
  console.log(`Project: ${input.url.host}`)
  await grantAdmin(input)
  console.log(`${input.phone} is now an active admin.`)
} catch (error) {
  console.error(`Failed. ${error.message}`)
  process.exitCode = 1
}
