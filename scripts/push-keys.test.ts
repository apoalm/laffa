import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, expect, it } from 'vitest'

const script = fileURLToPath(new URL('push-keys.mjs', import.meta.url))
const FUNCTIONS = 'supabase/functions/.env'
const SITES = ['apps/web/.env.local', 'apps/partners/.env.local']
let root: string
const read = (file: string) => readFileSync(join(root, file), 'utf8')
const run = () => execFileSync(process.execPath, [script], { cwd: root, encoding: 'utf8' })
const valueOf = (text: string, name: string) => new RegExp(`^${name}=(.*)$`, 'm').exec(text)?.[1]

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'laffa-push-'))
  for (const folder of ['supabase/functions', 'apps/web', 'apps/partners']) mkdirSync(join(root, folder), { recursive: true })
  writeFileSync(join(root, FUNCTIONS), 'BUNNY_PUBLIC_ZONE=zone')
  writeFileSync(join(root, SITES[0]!), 'VITE_MEDIA_HOST=media.test\n')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

it('makes the keys, keeps what is there, and shows nothing but the public one', async () => {
  const said = run()
  const secrets = read(FUNCTIONS)
  expect(valueOf(secrets, 'BUNNY_PUBLIC_ZONE')).toBe('zone')
  const [publicKey, privateKey, secret] = ['PUSH_PUBLIC_KEY', 'PUSH_PRIVATE_KEY', 'PUSH_SECRET'].map((name) => valueOf(secrets, name)!) as [string, string, string]
  expect(publicKey).toMatch(/^B[A-Za-z0-9_-]{86}$/)
  expect(privateKey).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(secret.length).toBeGreaterThanOrEqual(32)
  // The owner of the project writes it: the services of the browsers see it.
  expect(valueOf(secrets, 'PUSH_CONTACT')).toBe('')
  for (const site of SITES) expect(valueOf(read(site), 'VITE_PUSH_PUBLIC_KEY')).toBe(publicKey)
  expect(valueOf(read(SITES[0]!), 'VITE_MEDIA_HOST')).toBe('media.test')
  expect(said).toContain(publicKey)
  for (const hidden of [privateKey, secret]) expect(said).not.toContain(hidden)

  // The two belong together: what one signs, the other one proves.
  const { vapidHeader, fromBase64Url } = await import('../supabase/functions/_shared/web-push.ts')
  const token = (await vapidHeader('https://a.test/x', { publicKey, privateKey, contact: 'https://b.test' }, 0)).slice('vapid t='.length).split(', k=')[0]!
  const key = await crypto.subtle.importKey('raw', fromBase64Url(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  const at = token.lastIndexOf('.')
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromBase64Url(token.slice(at + 1)), new TextEncoder().encode(token.slice(0, at)))).toBe(true)
})

it('fills the empty lines of files that were copied from the examples', () => {
  const copy = (from: string, to: string) => writeFileSync(join(root, to), readFileSync(fileURLToPath(new URL(`../${from}`, import.meta.url)), 'utf8'))
  copy('supabase/functions/.env.example', FUNCTIONS)
  copy('apps/web/.env.example', SITES[0]!)
  copy('apps/partners/.env.example', SITES[1]!)
  const said = run()
  const publicKey = valueOf(read(FUNCTIONS), 'PUSH_PUBLIC_KEY')!.trim()
  expect(publicKey).toMatch(/^B[A-Za-z0-9_-]{86}$/)
  expect(said).toContain(publicKey)
  for (const name of ['PUSH_PRIVATE_KEY', 'PUSH_SECRET']) expect(valueOf(read(FUNCTIONS), name)!.trim().length).toBeGreaterThanOrEqual(32)
  for (const site of SITES) {
    expect(valueOf(read(site), 'VITE_PUSH_PUBLIC_KEY')!.trim()).toBe(publicKey)
    expect(read(site).match(/VITE_PUSH_PUBLIC_KEY=/g)).toHaveLength(1)
  }
})

it.each([['there are keys already', true], ['there are none', false]])('stops if a site has the key of another project, and %s', (_, hasKeys) => {
  if (hasKeys) run()
  writeFileSync(join(root, SITES[1]!), `VITE_PUSH_PUBLIC_KEY=B${'x'.repeat(86)}\n`)
  const before = [FUNCTIONS, ...SITES].map(read)
  expect(run).toThrow(/apps\/partners\/\.env\.local has another public key/)
  expect([FUNCTIONS, ...SITES].map(read)).toEqual(before)
})

it('never replaces a key: every device that subscribed with it would go silent', () => {
  run()
  const before = [FUNCTIONS, ...SITES].map(read)
  run()
  expect([FUNCTIONS, ...SITES].map(read)).toEqual(before)
})
