// @vitest-environment jsdom
import { createI18n } from '@laffa/shared'
import { toast, Toaster } from '@laffa/ui/components/toaster'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PushAskCard } from './ask-card'
import { PushDeviceCard } from './device-card'
import type { PushState } from './device'
import { ANDROID, fakeBrowser, iphone, LAPTOP, resetBrowser } from './fake-browser'
import type { Push } from './use-push'

const push = vi.hoisted(() => ({ current: {} as unknown }))
vi.mock('./use-push', async (original) => ({ ...(await original<object>()), usePush: () => push.current }))

const actions = { turnOn: vi.fn<Push['turnOn']>(), turnOff: vi.fn<Push['turnOff']>(), later: vi.fn() }
const now = (state: PushState, more: Partial<Push> = {}) => (push.current = { state, problem: null, isComputer: false, mayAsk: true, ...actions, ...more })

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset()
  actions.turnOn.mockResolvedValue('on')
  actions.turnOff.mockResolvedValue()
  fakeBrowser()
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  resetBrowser()
})

const show = (card: React.ReactNode) =>
  render(
    <I18nextProvider i18n={createI18n('en', { ar: {}, en: {} })}>
      {card}
      <Toaster dir="ltr" containerAriaLabel="Notifications" />
    </I18nextProvider>,
  )
const click = (button: HTMLElement) => act(async () => void fireEvent.click(button))
const press = (name: string) => click(screen.getByRole('button', { name }))
const buttons = () => screen.queryAllByRole('button').map((button) => button.textContent)

describe('the card that asks', () => {
  const ask = () => show(<PushAskCard title="Don’t miss an order" hint="Every new order reaches you." />)

  it('asks in its own words first, and turns it on with one press', async () => {
    now('off')
    ask()
    expect(screen.getByText('Every new order reaches you.')).toBeTruthy()
    await press('Turn on notifications')
    expect(actions.turnOn).toHaveBeenCalledOnce()
    expect(await screen.findByText('Notifications are on for this device.')).toBeTruthy()
  })

  it.each([
    ['blocked', 'Your browser blocked notifications. See how to fix it in “Account”.'], ['failed', 'We couldn’t turn them on. Check your connection and try again.'],
    ['invalid', 'This browser sent something we can’t use. Update it and try again.'],
  ] as const)('says what went wrong: %s', async (outcome, text) => {
    now('off')
    actions.turnOn.mockResolvedValue(outcome)
    ask()
    await press('Turn on notifications')
    expect(await screen.findByText(text)).toBeTruthy()
  })

  it.each(['Turn on notifications', 'Not now'])('leaves the focus on the page when it goes away with its buttons: %s', async (name) => {
    now('off')
    const page = (card: React.ReactNode) => <I18nextProvider i18n={createI18n('en', { ar: {}, en: {} })}><main>{card}</main></I18nextProvider>
    const { rerender } = render(page(<PushAskCard title="Don’t miss an order" hint="Every new order reaches you." />))
    screen.getByRole('button', { name }).focus()
    await press(name)
    now('on', { mayAsk: false })
    rerender(page(<PushAskCard title="Don’t miss an order" hint="Every new order reaches you." />))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('main')))
  })

  it('goes away for now, and says where it can be turned on', async () => {
    now('off')
    ask()
    await press('Not now')
    expect(actions.later).toHaveBeenCalledOnce()
    expect(await screen.findByText('You can turn them on any time in “Account”.')).toBeTruthy()
  })

  it('stays while the browser asks', () => {
    now('asking')
    ask()
    expect(screen.getByRole('button', { name: 'Turn on notifications' }).getAttribute('aria-busy')).toBe('true')
  })

  it('shows somebody with an iPhone how to add Laffa to the home screen', async () => {
    fakeBrowser({ userAgent: iphone('17.5') })
    now('homeScreen')
    ask()
    expect(screen.getByText('On iPhone, you need to add Laffa to your Home Screen first.')).toBeTruthy()
    await press('Show me how')
    const sheet = within(await screen.findByRole('dialog', { name: 'Add Laffa to your Home Screen' }))
    expect(sheet.getAllByRole('listitem').map((step) => step.textContent)).toEqual([
      '1In Safari, tap  Share. If you don’t see it, tap this first: More', '2Scroll to Add to Home Screen, and tap “Add”.', '3Open Laffa from the new icon, and sign in.', '4Turn on notifications in “Account”.',
    ])
    expect(actions.turnOn).not.toHaveBeenCalled()
  })

  it('is not there if there is nothing to ask', () => {
    now('off', { mayAsk: false })
    ask()
    expect(screen.queryByText('Don’t miss an order')).toBeNull()
  })
})

describe('the card of this device', () => {
  const device = (more: object = {}) => show(<PushDeviceCard gets="new orders, and your money." {...more} />)
  const toggle = () => screen.queryByRole('switch', { name: 'Notifications on this device' })

  it.each([
    ['on', 'On, even when this page is closed.', 'true', []], ['off', 'Off. Nothing reaches you while this page is closed.', 'false', []], ['asking', 'Your browser is asking now. Press “Allow”.', 'true', []],
    ['saving', 'Loading', 'true', []], ['loading', 'Loading', 'false', []], ['blocked', 'Your browser blocks notifications from Laffa.', null, ['How do I allow them?']],
    ['homeScreen', 'On iPhone, you need to add Laffa to your Home Screen first.', null, ['Show me how']], ['oldIphone', 'This iPhone needs iOS 16.4 or later.', null, []],
    ['unsupported', 'This browser can’t show notifications. Open Laffa in Chrome.', null, []],
  ] as const)('%s', (state, text, checked, more) => {
    now(state)
    device()
    expect(screen.getByText(text)).toBeTruthy()
    expect(toggle()?.getAttribute('aria-checked') ?? null).toBe(checked)
    expect(buttons().filter(Boolean)).toEqual(more)
    // What somebody gets is said once they get it.
    expect(screen.queryByText(/new orders, and your money/) !== null).toBe(state === 'on')
  })

  it('turns it on and off', async () => {
    now('off')
    const { unmount } = device()
    await click(toggle()!)
    expect(actions.turnOn).toHaveBeenCalledOnce()
    unmount()
    now('on')
    device()
    await click(toggle()!)
    expect(actions.turnOff).toHaveBeenCalledOnce()
  })

  it('says that it did not work', () => {
    now('off', { problem: 'failed' })
    device()
    expect(screen.getByRole('alert').textContent).toBe('We couldn’t turn them on. Check your connection and try again.')
  })

  it('does not blame the connection for what the browser sent', () => {
    now('off', { problem: 'invalid' })
    device()
    expect(screen.getByRole('alert').textContent).toBe('This browser sent something we can’t use. Update it and try again.')
  })

  it('tells the truth on a computer, which hears nothing once its browser is closed', () => {
    now('on', { isComputer: true })
    const { unmount } = device()
    expect(screen.getByText('On while the browser is open, even minimized.')).toBeTruthy()
    expect(screen.getByText(/Turn them on on your phone too/)).toBeTruthy()
    unmount()
    device({ hasPhoneHint: false })
    expect(screen.queryByText(/Turn them on on your phone too/)).toBeNull()
  })

  it('has its own words for an admin', () => {
    now('off')
    device({ offText: 'Off. You only hear of things in the dashboard.' })
    expect(screen.getByText('Off. You only hear of things in the dashboard.')).toBeTruthy()
  })
})

describe('how to allow them again', () => {
  async function help(userAgent: string) {
    fakeBrowser({ userAgent, standalone: true })
    now('blocked')
    show(<PushDeviceCard gets="new orders." />)
    await press('How do I allow them?')
    return within(await screen.findByRole('dialog', { name: 'Allow notifications from Laffa' }))
  }

  it.each([
    ['a phone with Android', ANDROID, /won’t let us ask again/, ['1Tap Site settings next to the address at the top.', '2Open Permissions and then Notifications', '3Choose “Allow”, and come back here.']],
    ['a laptop', LAPTOP, /won’t let us ask again/, ['1Click Site settings next to the address at the top.', '2Turn on Notifications', '3Come back here and press the button.']],
    ['an iPhone', iphone('17.5'), /in the settings of your iPhone/, ['1Open Settings on your iPhone, then “Notifications”.', '2Choose “Laffa” in the list.', '3Turn on “Allow Notifications”, and come back here.']],
  ])('has the steps of %s', async (_, userAgent, why, steps) => {
    const sheet = await help(userAgent)
    expect(sheet.getByText(why)).toBeTruthy()
    expect(sheet.getAllByRole('listitem').map((step) => step.textContent)).toEqual(steps)
  })

  it('names a button that is only a drawing for somebody who hears the page, and shows no word for it', async () => {
    const sheet = await help(ANDROID)
    expect(sheet.getByText('Site settings').className).toBe('sr-only')
    expect(sheet.getByText('Notifications').className).not.toContain('sr-only')
  })

  it.each([
    ['failed', 'We couldn’t turn them on. Check your connection and try again.'], ['invalid', 'This browser sent something we can’t use. Update it and try again.'],
  ] as const)('stays, and says so, if it did not work: not every page behind it would (%s)', async (outcome, text) => {
    const sheet = await help(ANDROID)
    actions.turnOn.mockResolvedValueOnce(outcome)
    await click(sheet.getByRole('button', { name: 'I allowed them, turn them on' }))
    expect((await sheet.findByRole('alert')).textContent).toBe(text)
    await click(sheet.getByRole('button', { name: 'I allowed them, turn them on' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('looks again when somebody says that they did it', async () => {
    const sheet = await help(ANDROID)
    actions.turnOn.mockResolvedValueOnce('blocked')
    await click(sheet.getByRole('button', { name: 'I allowed them, turn them on' }))
    expect((await sheet.findByRole('alert')).textContent).toBe('They’re still blocked. Check the steps again.')
    await click(sheet.getByRole('button', { name: 'I allowed them, turn them on' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(actions.turnOn).toHaveBeenCalledTimes(2)
  })
})
