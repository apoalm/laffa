// Makes the keys for notifications, once for each project: pnpm push:keys
// It adds them to supabase/functions/.env, and the public one to .env.local of both sites. Git ignores all three.
// Never print the private key or the secret, and never replace a key: every device subscribed with the public one.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const FUNCTIONS = 'supabase/functions/.env'
const SITES = ['apps/web/.env.local', 'apps/partners/.env.local']

const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '')
const valueOf = (text, name) => new RegExp(`^${name}=(.*)$`, 'm').exec(text)?.[1].trim()

/** Adds the lines that are missing and fills the empty ones, as in a copy of the example. It touches no other. */
function add(file, values) {
  let text = read(file)
  const before = text
  const missing = []
  for (const [name, value] of Object.entries(values)) {
    const now = valueOf(text, name)
    if (now === undefined) missing.push([name, value])
    else if (now === '') text = text.replace(new RegExp(`^${name}=[ \\t]*`, 'm'), () => `${name}=${value}`)
  }
  if (missing.length === 0 && text === before) return
  const lines = missing.map(([name, value]) => `${name}=${value}\n`).join('')
  writeFileSync(file, `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${lines}`)
}

async function makeKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const point = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey))
  const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { PUSH_PUBLIC_KEY: point.toString('base64url'), PUSH_PRIVATE_KEY: d }
}

const text = read(FUNCTIONS)
const has = ['PUSH_PUBLIC_KEY', 'PUSH_PRIVATE_KEY'].filter((name) => valueOf(text, name))
if (has.length === 1) {
  console.error(`${FUNCTIONS} has ${has[0]} without the other key. They belong together, so nothing was changed.`)
  process.exit(1)
}
// A device belongs to the key that it subscribed with, and only the other half of that key may write to it.
const wrong = SITES.find((site) => valueOf(read(site), 'VITE_PUSH_PUBLIC_KEY') && valueOf(read(site), 'VITE_PUSH_PUBLIC_KEY') !== valueOf(text, 'PUSH_PUBLIC_KEY'))
if (wrong) {
  console.error(`${wrong} has another public key than ${FUNCTIONS}. Use the keys that belong to this project, so nothing was changed.`)
  process.exit(1)
}
if (has.length === 0) add(FUNCTIONS, await makeKeys())
add(FUNCTIONS, { PUSH_SECRET: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex'), PUSH_CONTACT: '' })

const publicKey = valueOf(read(FUNCTIONS), 'PUSH_PUBLIC_KEY')
for (const site of SITES) add(site, { VITE_PUSH_PUBLIC_KEY: publicKey })
console.log(`The public key, which is no secret: ${publicKey}`)
if (!valueOf(read(FUNCTIONS), 'PUSH_CONTACT')) {
  console.log(`Now write PUSH_CONTACT in ${FUNCTIONS}: the https address of the site, or mailto: and an email. Google, Apple, Mozilla and Microsoft see it.`)
}
