// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { fakeBrowser, iphone, KEY, resetBrowser as resetPush } from '@laffa/web-core/push/fake-browser'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { bootstrapOf, customer, deviceOf, heading, openPage, press, refuse, resetBrowser, stubBrowser, written } from '../../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

beforeAll(() => {
  stubBrowser()
  vi.stubEnv('VITE_PUSH_PUBLIC_KEY', KEY)
})
beforeEach(() => {
  resetBrowser()
  mocks.client.current = deviceOf('user-1')
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
})
afterEach(() => {
  act(() => void toast.dismiss())
  cleanup()
  resetPush()
})

const toggle = () => screen.findByRole('switch', { name: 'Notifications on this device' })
/** It shows the answer at once, and takes the next press only when that is saved. */
const isSettled = (isOn: boolean) =>
  waitFor(async () => {
    const button = await toggle()
    expect([button.getAttribute('aria-checked'), button.getAttribute('aria-busy')]).toEqual([String(isOn), null])
  })
const open = async () => {
  await openPage('/account')
  await heading('Account', 1)
}

it('turns the notifications of this device on and off', async () => {
  const browser = fakeBrowser()
  await open()
  await screen.findByText('On this device')
  await userEvent.click(await toggle())
  await isSettled(true)
  expect(written('rpc/save_push_device')).toHaveLength(1)
  await userEvent.click(await toggle())
  await isSettled(false)
  expect(browser.subscription).toBeNull()
})

it('says out loud that the browser is asking', async () => {
  fakeBrowser().requestPermission.mockReturnValue(new Promise(() => {}))
  await open()
  await userEvent.click(await toggle())
  expect((await screen.findByText('Your browser is asking now. Press “Allow”.')).closest('[role=status]')).not.toBeNull()
})

it('says so if that did not work', async () => {
  fakeBrowser()
  resetBrowser({ 'rpc/save_push_device': refuse() })
  await open()
  await userEvent.click(await toggle())
  await screen.findByText('We couldn’t turn them on. Check your connection and try again.')
  expect((await toggle()).getAttribute('aria-checked')).toBe('false')
})

it('does not blame the connection for what the browser sent', async () => {
  fakeBrowser()
  resetBrowser({ 'rpc/save_push_device': refuse('push_device_invalid') })
  await open()
  await userEvent.click(await toggle())
  await screen.findByText('This browser sent something we can’t use. Update it and try again.')
})

it('leads to the steps in a browser that refuses, and on an iPhone', async () => {
  fakeBrowser({ permission: 'denied' })
  await open()
  await press(/Blocked by your browser.*Allow/)
  await screen.findByRole('dialog', { name: 'Allow notifications from Laffa' })
  cleanup()
  resetPush()
  fakeBrowser({ userAgent: iphone('17.5'), standalone: false, hasPush: false })
  await open()
  await press(/Add Laffa to your Home Screen first.*Show me how/)
  await screen.findByRole('dialog', { name: 'Add Laffa to your Home Screen' })
})

it('says why there is nothing to turn on', async () => {
  fakeBrowser({ hasPush: false })
  await open()
  await screen.findByText('This browser can’t show notifications. Open Laffa in Chrome.')
  expect(screen.queryByRole('switch')).toBeNull()
})

it('is not there for a guest, whom nobody could tell anything', async () => {
  fakeBrowser()
  mocks.client.current = deviceOf(null)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
  await open()
  expect(screen.queryByText('On this device')).toBeNull()
})
