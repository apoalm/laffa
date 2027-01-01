import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { expect, it } from 'vitest'

const script = fileURLToPath(new URL('setup-function.mjs', import.meta.url))
// Nothing listens there, so a run that passes every check ends at the connection.
const GOOD = { SUPABASE_URL: 'https://127.0.0.1:9', SUPABASE_SECRET_KEY: 'sb_secret_test', PUSH_SECRET: 's'.repeat(40), MEDIA_CLEANUP_SECRET: 's'.repeat(40), PUSH_CONTACT: 'https://laffa.test' }
const run = (name: string, env: object = {}) => spawnSync(process.execPath, [script, name], { env: { ...GOOD, ...env }, encoding: 'utf8' })

it.each(['https://laffa.test', 'mailto:help@laffa.test'])('takes a contact that the browsers accept: %s', (contact) => {
  expect(run('push', { PUSH_CONTACT: contact }).stderr).toContain('Could not reach 127.0.0.1:9')
})

it.each(['', 'laffa.test', 'help@laffa.test', 'http://laffa.test'])('refuses one that Apple does not: "%s"', (contact) => {
  const { status, stderr } = run('push', { PUSH_CONTACT: contact })
  expect(status).toBe(1)
  expect(stderr).toContain('PUSH_CONTACT')
})

it('asks for a contact only where there is one', () => {
  expect(run('media', { PUSH_CONTACT: '' }).stderr).toContain('Could not reach')
})
