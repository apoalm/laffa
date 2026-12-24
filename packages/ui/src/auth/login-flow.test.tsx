// @vitest-environment jsdom
import type { AuthActions } from '@laffa/api'
import { AppError, type AppErrorCode, createI18n, type Locale, type LoginStep, type Surface } from '@laffa/shared'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'

import { LoginFlow, type LoginSession } from './login-flow'

const PHONE = '+201012345678'
const OTHER_PHONE = '+201112345678'
const NOW = new Date('2026-12-24T12:00:00Z').getTime()
const secondsAgo = (seconds: number) => NOW - seconds * 1000

const actions = {
  checkPhone: vi.fn<AuthActions['checkPhone']>(),
  sendCode: vi.fn<AuthActions['sendCode']>(),
  verifyCode: vi.fn<AuthActions['verifyCode']>(),
  signIn: vi.fn<AuthActions['signIn']>(),
  setPassword: vi.fn<AuthActions['setPassword']>(),
  completeRegistration: vi.fn<AuthActions['completeRegistration']>(),
  signOut: vi.fn<AuthActions['signOut']>(),
}
const onAuthenticated = vi.fn<() => Promise<void>>()
const onVerified = vi.fn<(next: 'profile' | 'new-password') => Promise<void>>()
const onBrowseAsGuest = vi.fn()

type Start = {
  step: LoginStep
  session?: { phone?: string; codeSentAt?: number }
  surface?: Surface
  locale?: Locale
  guest?: boolean
}

let current: { step: LoginStep; session: { phone: string | null; codeSentAt: number | null } }
let goTo: (step: LoginStep) => void

/** Keeps the step and the session, as an app does. */
function App({ step: firstStep, session: firstSession, surface = 'customer', locale = 'en', guest = true }: Start) {
  const [step, setStep] = useState(firstStep)
  const [phone, setPhone] = useState(firstSession?.phone ?? null)
  const [codesSentAt, setCodesSentAt] = useState<LoginSession['codesSentAt']>(
    firstSession?.phone && firstSession.codeSentAt ? { [firstSession.phone]: firstSession.codeSentAt } : {},
  )
  current = { step, session: { phone, codeSentAt: (phone && codesSentAt[phone]) || null } }
  goTo = setStep
  return (
    <LoginFlow
      surface={surface}
      step={step}
      onStepChange={setStep}
      session={{ phone, codesSentAt }}
      onPhoneChange={setPhone}
      onCodeSent={(to, sentAt) => setCodesSentAt((codes) => ({ ...codes, [to]: sentAt }))}
      actions={actions}
      locale={locale}
      logoSrc="/logo.webp"
      headerEnd={<button type="button">EN</button>}
      onBrowseAsGuest={guest ? onBrowseAsGuest : undefined}
      onVerified={async (next) => {
        await onVerified(next)
        setStep(next)
      }}
      onAuthenticated={onAuthenticated}
    />
  )
}

const page = (props: Start) => (
  <StrictMode>
    <I18nextProvider i18n={createI18n(props.locale ?? 'en', { ar: {}, en: {} })}>
      <App {...props} />
    </I18nextProvider>
  </StrictMode>
)

function start(props: Start) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(page(props))
  return user
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const title = () => screen.getByRole('heading', { level: 1 })
const refuse = (code: AppErrorCode) => new AppError(code)
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** Lets a mocked action answer only when told to. */
function hold<T>(mock: { mockReturnValueOnce(value: Promise<T>): unknown }) {
  let settle!: { resolve(value: T): void; reject(error: unknown): void }
  mock.mockReturnValueOnce(new Promise<T>((resolve, reject) => (settle = { resolve, reject })))
  return settle
}

beforeAll(() => {
  // jsdom has neither; input-otp and Radix call them.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  document.elementFromPoint = () => null
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true })
  actions.checkPhone.mockResolvedValue('new')
  for (const name of ['sendCode', 'verifyCode', 'signIn', 'setPassword', 'completeRegistration', 'signOut'] as const) {
    actions[name].mockResolvedValue()
  }
  onAuthenticated.mockResolvedValue()
  onVerified.mockResolvedValue()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('welcome', () => {
  test('offers to sign in or to browse', async () => {
    const user = start({ step: 'welcome' })
    expect(title().textContent).toBe('Welcome to Laffa')
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    await user.click(button('Browse as guest'))
    expect(onBrowseAsGuest).toHaveBeenCalledOnce()
    await user.click(button('Sign in'))
    expect(current.step).toBe('phone')
  })

  test('has no guest button or hint where guests cannot browse', () => {
    start({ step: 'welcome', surface: 'partners', guest: false })
    expect(screen.queryByRole('button', { name: 'Browse as guest' })).toBeNull()
    expect(screen.queryByText(/fill your cart/)).toBeNull()
  })
})

describe('phone', () => {
  test('a new number gets a code', async () => {
    const user = start({ step: 'phone' })
    await user.type(field('Mobile number'), '٠١٠ ١٢٣٤ ٥٦٧٨{Enter}')
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.checkPhone).toHaveBeenCalledExactlyOnceWith(PHONE)
    expect(actions.sendCode).toHaveBeenCalledExactlyOnceWith(PHONE, { createUser: true })
    expect(current.session.phone).toBe(PHONE)
    expect(current.session.codeSentAt).toBeGreaterThanOrEqual(NOW)
  })

  test('a registered number goes to the password without a message', async () => {
    actions.checkPhone.mockResolvedValue('registered')
    const user = start({ step: 'phone' })
    await user.type(field('Mobile number'), '1012345678')
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('password'))
    expect(actions.sendCode).not.toHaveBeenCalled()
    expect(current.session).toEqual({ phone: PHONE, codeSentAt: null })
  })

  test('a wrong number is refused without a request, until it is right', async () => {
    const user = start({ step: 'phone' })
    await user.type(field('Mobile number'), '10 1234 56{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('Enter a valid mobile number, like 010 1234 5678')
    expect(actions.checkPhone).not.toHaveBeenCalled()
    expect(field('Mobile number').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(field('Mobile number'))
    expect(button('Continue').disabled).toBe(true)

    await user.type(field('Mobile number'), '78')
    await waitFor(() => expect(button('Continue').disabled).toBe(false))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('keeps what was typed before React started', async () => {
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(page({ step: 'phone' }))
    field('Mobile number').value = '1012345678'
    render(page({ step: 'phone' }), { container, hydrate: true })
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(button('Continue'))
    await waitFor(() => expect(actions.checkPhone).toHaveBeenCalledExactlyOnceWith(PHONE))
    container.remove()
  })

  test('an empty field is a wrong number', async () => {
    const user = start({ step: 'phone' })
    await user.click(button('Continue'))
    expect((await screen.findByRole('alert')).textContent).toMatch(/valid mobile number/)
  })

  test('the same number within 45 seconds goes back to its code without another message', async () => {
    const user = start({ step: 'phone', session: { phone: PHONE, codeSentAt: secondsAgo(20) } })
    expect(field('Mobile number').value).toBe('10 1234 5678')
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.sendCode).not.toHaveBeenCalled()
    expect(current.session.codeSentAt).toBe(secondsAgo(20))
  })

  test('the same number after 45 seconds gets another code', async () => {
    const user = start({ step: 'phone', session: { phone: PHONE, codeSentAt: secondsAgo(50) } })
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.sendCode).toHaveBeenCalledOnce()
    expect(current.session.codeSentAt).toBeGreaterThanOrEqual(NOW)
  })

  test('another number gets its own code at once', async () => {
    const user = start({ step: 'phone', session: { phone: OTHER_PHONE, codeSentAt: secondsAgo(5) } })
    await user.clear(field('Mobile number'))
    await user.type(field('Mobile number'), '1012345678{Enter}')
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.sendCode).toHaveBeenCalledExactlyOnceWith(PHONE, { createUser: true })
  })

  test('pressing twice sends one request', async () => {
    const check = hold(actions.checkPhone)
    const user = start({ step: 'phone' })
    await user.type(field('Mobile number'), '1012345678')
    const form = button('Continue').closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    await user.click(button('Continue'))
    await waitFor(() => expect(actions.checkPhone).toHaveBeenCalled())
    check.resolve('new')
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.checkPhone).toHaveBeenCalledOnce()
    expect(actions.sendCode).toHaveBeenCalledOnce()
  })

  test.each([
    ['network', 'We couldn’t connect. Check your connection and try again.'],
    ['too_many_requests', 'Too many tries. Wait a little and try again.'],
  ] as const)('%s is said on the screen, and pressing again tries again', async (code, text) => {
    actions.checkPhone.mockRejectedValueOnce(refuse(code))
    const user = start({ step: 'phone', session: { phone: PHONE } })
    await user.click(button('Continue'))
    expect((await screen.findByRole('alert')).textContent).toBe(text)
    expect(field('Mobile number').getAttribute('aria-invalid')).toBeNull()
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('code'))
  })

  test('an error that is not ours is still said', async () => {
    actions.checkPhone.mockRejectedValueOnce(new Error('boom'))
    const user = start({ step: 'phone', session: { phone: PHONE } })
    await user.click(button('Continue'))
    expect((await screen.findByRole('alert')).textContent).toBe('Something went wrong. Try again in a moment.')
  })

  test('an answer that comes after leaving the screen changes nothing', async () => {
    const check = hold(actions.checkPhone)
    const user = start({ step: 'phone', session: { phone: PHONE } })
    await user.click(button('Continue'))
    await waitFor(() => expect(actions.checkPhone).toHaveBeenCalled())
    await user.click(button('Back'))
    expect(current.step).toBe('welcome')
    await act(async () => check.resolve('registered'))
    expect(current.step).toBe('welcome')
  })
})

describe('password', () => {
  const session = { phone: PHONE }

  test('signs in', async () => {
    const user = start({ step: 'password', session })
    expect(screen.getByText('+20 10 1234 5678').getAttribute('dir')).toBe('ltr')
    await user.type(field('Password'), 'secret 12{Enter}')
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    expect(actions.signIn).toHaveBeenCalledExactlyOnceWith({ phone: PHONE, password: 'secret 12' })
  })

  test('a wrong password is said under the field, which gets the focus', async () => {
    actions.signIn.mockRejectedValueOnce(refuse('wrong_password'))
    const user = start({ step: 'password', session })
    await user.type(field('Password'), 'wrong-one')
    await user.click(button('Sign in'))
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong password.')
    expect(document.activeElement).toBe(field('Password'))
    expect(field('Password').getAttribute('aria-invalid')).toBe('true')
    expect(button('Sign in').disabled).toBe(false)
    expect(onAuthenticated).not.toHaveBeenCalled()
  })

  test('an empty password is wrong without a request', async () => {
    const user = start({ step: 'password', session })
    await user.click(button('Sign in'))
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong password.')
    expect(actions.signIn).not.toHaveBeenCalled()
  })

  test('says so when the sign-in worked but the account did not load, and tries again', async () => {
    onAuthenticated.mockRejectedValueOnce(refuse('network'))
    const user = start({ step: 'password', session })
    await user.type(field('Password'), 'secret123')
    await user.click(button('Sign in'))
    expect((await screen.findByRole('alert')).textContent).toMatch(/couldn’t connect/)
    await user.click(button('Sign in'))
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(2))
  })

  test('the number can be changed', async () => {
    const user = start({ step: 'password', session })
    await user.click(button('Change number'))
    expect(current.step).toBe('phone')
  })

  test('forgetting it sends one code, which leads to a new password', async () => {
    const user = start({ step: 'password', session })
    await user.dblClick(button('Forgot password?'))
    await waitFor(() => expect(current.step).toBe('forgot'))
    expect(actions.sendCode).toHaveBeenCalledExactlyOnceWith(PHONE, { createUser: false })
    expect(title().textContent).toBe('Forgot password')

    await user.type(field('Enter the code'), '123456{Enter}')
    await waitFor(() => expect(current.step).toBe('new-password'))
    expect(onVerified).toHaveBeenCalledExactlyOnceWith('new-password')
    expect(actions.sendCode).toHaveBeenCalledOnce()
  })

  test('forgetting it again within 45 seconds goes back to the same code', async () => {
    const user = start({ step: 'password', session: { phone: PHONE, codeSentAt: secondsAgo(20) } })
    await user.click(button('Forgot password?'))
    await waitFor(() => expect(current.step).toBe('forgot'))
    expect(actions.sendCode).not.toHaveBeenCalled()
  })

  test('stays here when the code cannot be sent', async () => {
    actions.sendCode.mockRejectedValueOnce(refuse('too_many_codes'))
    const user = start({ step: 'password', session })
    await user.click(button('Forgot password?'))
    expect((await screen.findByRole('alert')).textContent).toMatch(/another code yet/)
    expect(current.step).toBe('password')
  })
})

describe('code', () => {
  const sent = (seconds: number) => ({ step: 'code' as const, session: { phone: PHONE, codeSentAt: secondsAgo(seconds) } })
  const code = () => field('Enter the code')

  test('is confirmed by the button only, once it has six digits', async () => {
    const user = start(sent(0))
    await user.type(code(), '12345')
    expect(button('Confirm').disabled).toBe(true)
    await user.type(code(), '٦')
    expect(button('Confirm').disabled).toBe(false)
    expect(actions.verifyCode).not.toHaveBeenCalled()
    await user.click(button('Confirm'))
    await waitFor(() => expect(current.step).toBe('profile'))
    expect(actions.verifyCode).toHaveBeenCalledExactlyOnceWith({ phone: PHONE, code: '123456', sentAt: NOW })
    expect(onVerified).toHaveBeenCalledExactlyOnceWith('profile')
  })

  test('a wrong code stays editable, beside the countdown', async () => {
    actions.verifyCode.mockRejectedValueOnce(refuse('code_invalid'))
    const user = start(sent(10))
    await user.type(code(), '482193{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('That code isn’t right. Check it and try again.')
    expect(code().getAttribute('aria-invalid')).toBe('true')
    expect(code().disabled).toBe(false)
    expect(code().value).toBe('482193')
    expect(document.activeElement).toBe(code())
    expect(screen.getByText(/Resend code in/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send a new code' })).toBeNull()

    await user.type(code(), '{Backspace}')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('an expired code is locked, and a new one replaces it', async () => {
    actions.verifyCode.mockRejectedValueOnce(refuse('code_expired'))
    const user = start(sent(10))
    await user.type(code(), '482193{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('This code has expired. Send a new one.')
    expect(code().disabled).toBe(true)
    expect(button('Confirm').disabled).toBe(true)
    expect(screen.queryByText(/Resend code in/)).toBeNull()
    expect(document.activeElement).toBe(button('Send a new code'))

    await user.click(button('Send a new code'))
    expect(actions.sendCode).toHaveBeenCalledExactlyOnceWith(PHONE, { createUser: true })
    await waitFor(() => expect(code().disabled).toBe(false))
    expect(code().value).toBe('')
    expect(document.activeElement).toBe(code())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText(/Resend code in/)).toBeTruthy()
  })

  test('expires by itself after five minutes', async () => {
    start(sent(295))
    expect(code().disabled).toBe(false)
    await wait(6000)
    expect(code().disabled).toBe(true)
    expect(screen.getByRole('alert').textContent).toMatch(/expired/)
    expect(button('Send a new code')).toBeTruthy()
  })

  test('counts down to the button, also when the tab was asleep', async () => {
    start(sent(0))
    expect(screen.getByText('0:45')).toBeTruthy()
    await wait(5000)
    expect(screen.getByText('0:40')).toBeTruthy()

    // A tab in the background gets no timers: only the clock moves.
    vi.setSystemTime(NOW + 38_000)
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByText('0:07')).toBeTruthy()
    vi.setSystemTime(NOW + 46_000)
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.queryByText(/Resend code in/)).toBeNull()
    expect(button('Send a new code')).toBeTruthy()
    expect(code().disabled).toBe(false)
  })

  test('says why a new code was not sent', async () => {
    actions.sendCode.mockRejectedValueOnce(refuse('sms_failed'))
    const user = start(sent(60))
    await user.click(button('Send a new code'))
    expect((await screen.findByRole('alert')).textContent).toMatch(/wasn’t sent/)
    expect(current.session.codeSentAt).toBe(secondsAgo(60))
  })

  test('a code for a new password never creates an account', async () => {
    const user = start({ ...sent(60), step: 'forgot' })
    await user.click(button('Send a new code'))
    expect(actions.sendCode).toHaveBeenCalledExactlyOnceWith(PHONE, { createUser: false })
  })

  test('is not checked twice when only the account did not load', async () => {
    onVerified.mockRejectedValueOnce(refuse('network'))
    const user = start(sent(0))
    await user.type(code(), '123456{Enter}')
    expect((await screen.findByRole('alert')).textContent).toMatch(/couldn’t connect/)
    // The code is used up, so nothing about it is offered any more.
    expect(code().disabled).toBe(true)
    expect(document.activeElement).toBe(button('Try again'))
    expect(screen.queryByText(/Resend code in/)).toBeNull()
    await wait(400_000)
    expect(screen.queryByText(/expired/)).toBeNull()

    await user.click(button('Try again'))
    await waitFor(() => expect(current.step).toBe('profile'))
    expect(actions.verifyCode).toHaveBeenCalledOnce()
    expect(onVerified).toHaveBeenCalledTimes(2)
  })

  test('going back from there signs out, because the code already signed in', async () => {
    onVerified.mockRejectedValueOnce(refuse('network'))
    const user = start(sent(0))
    await user.type(code(), '123456{Enter}')
    await screen.findByRole('alert')
    await user.click(button('Back'))
    await waitFor(() => expect(current.step).toBe('phone'))
    expect(actions.signOut).toHaveBeenCalledOnce()
  })

  test('asks for the number when there is none', () => {
    start({ step: 'code' })
    expect(title().textContent).toBe('Your mobile number')
  })
})

describe('profile', () => {
  const session = { phone: PHONE }

  test('saves the password first, then the account', async () => {
    const order: string[] = []
    actions.setPassword.mockImplementation(async () => void order.push('password'))
    actions.completeRegistration.mockImplementation(async () => void order.push('registration'))
    onAuthenticated.mockImplementation(async () => void order.push('authenticated'))
    const user = start({ step: 'profile', session, locale: 'ar' })
    await user.type(field('اسمك'), '  سارة محمد ')
    await user.type(field('كلمة السر'), 'secret123')
    await user.type(field('عندك كود دعوة؟'), ' sara2345 ')
    await user.click(button('اعمل الحساب'))
    await waitFor(() => expect(order).toEqual(['password', 'registration', 'authenticated']))
    expect(actions.setPassword).toHaveBeenCalledExactlyOnceWith('secret123')
    expect(actions.completeRegistration).toHaveBeenCalledExactlyOnceWith({
      fullName: 'سارة محمد',
      role: 'customer',
      locale: 'ar',
      inviteCode: 'SARA2345',
    })
  })

  test('says what is missing, and focuses the first one', async () => {
    const user = start({ step: 'profile', session })
    await user.type(field('Password'), 'short')
    await user.click(button('Create account'))
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
      'Enter your name, 2 to 80 letters.',
      'This password is too weak. Use at least 8 letters or numbers.',
    ])
    expect(document.activeElement).toBe(field('Your name'))
    expect(actions.setPassword).not.toHaveBeenCalled()
  })

  test('a wrong invite code keeps everything else, and can be left out', async () => {
    actions.completeRegistration.mockRejectedValueOnce(refuse('invite_code_not_found'))
    const user = start({ step: 'profile', session })
    await user.type(field('Your name'), 'Sara')
    await user.type(field('Password'), 'secret123')
    await user.type(field('Have an invite code?'), 'SARA52')
    await user.click(button('Create account'))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('This invite code doesn’t exist. Check it or leave it empty.')
    expect(field('Have an invite code?').getAttribute('aria-describedby')).toBe(alert.id)
    expect(document.activeElement).toBe(field('Have an invite code?'))
    expect(field('Your name').value).toBe('Sara')
    expect(field('Password').value).toBe('secret123')

    await user.clear(field('Have an invite code?'))
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(button('Create account'))
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    expect(actions.completeRegistration.mock.lastCall?.[0]).toEqual({
      fullName: 'Sara',
      role: 'customer',
      locale: 'en',
      inviteCode: undefined,
    })
  })

  test('partners must choose their work, and have no invite code', async () => {
    const user = start({ step: 'profile', session, surface: 'partners' })
    expect(screen.queryByLabelText('Have an invite code?')).toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    await user.type(field('Your name'), 'Omar')
    await user.type(field('Password'), 'secret123')
    await user.click(button('Create account'))
    expect((await screen.findByRole('alert')).textContent).toBe('Choose your work from the list.')
    expect(actions.setPassword).not.toHaveBeenCalled()
    expect(screen.getByRole('radiogroup').contains(document.activeElement)).toBe(true)

    await user.click(screen.getByRole('radio', { name: 'Delivery driver' }))
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(button('Create account'))
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    expect(actions.completeRegistration.mock.lastCall?.[0]).toMatchObject({ role: 'driver', fullName: 'Omar' })
  })

  test('the work comes first when everything is missing', async () => {
    const user = start({ step: 'profile', session, surface: 'partners' })
    await user.click(button('Create account'))
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(3))
    expect(screen.getByRole('radiogroup').contains(document.activeElement)).toBe(true)
  })

  test('customers do not choose a role', () => {
    start({ step: 'profile', session })
    expect(screen.queryByRole('radiogroup')).toBeNull()
  })
})

describe('new password', () => {
  test('is saved, then opens the account', async () => {
    const user = start({ step: 'new-password' })
    await user.type(field('New password'), 'short{Enter}')
    expect((await screen.findByRole('alert')).textContent).toMatch(/too weak/)
    await user.clear(field('New password'))
    await user.type(field('New password'), 'secret123{Enter}')
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    expect(actions.setPassword).toHaveBeenCalledExactlyOnceWith('secret123')
    expect(actions.signIn).not.toHaveBeenCalled()
  })

  test('a password the server refuses is said under the field', async () => {
    actions.setPassword.mockRejectedValueOnce(refuse('weak_password'))
    const user = start({ step: 'new-password' })
    await user.type(field('New password'), 'password{Enter}')
    await screen.findByRole('alert')
    expect(document.activeElement).toBe(field('New password'))
    expect(field('New password').getAttribute('aria-invalid')).toBe('true')
  })
})

describe('moving between the steps', () => {
  const session = { phone: PHONE, codeSentAt: NOW }

  test.each([
    ['phone', 'welcome'],
    ['password', 'phone'],
    ['code', 'phone'],
    ['forgot', 'password'],
  ] as const)('back from %s goes to %s', async (from, to) => {
    const user = start({ step: from, session })
    await user.click(button('Back'))
    expect(current.step).toBe(to)
    expect(actions.signOut).not.toHaveBeenCalled()
  })

  test.each(['profile', 'new-password'] as const)('back from %s signs out first', async (from) => {
    const signOut = hold(actions.signOut)
    const user = start({ step: from, session })
    await user.dblClick(button('Back'))
    expect(current.step).toBe(from)
    // The device is signed out even when this fails.
    await act(async () => signOut.reject(refuse('network')))
    await waitFor(() => expect(current.step).toBe('phone'))
    expect(actions.signOut).toHaveBeenCalledOnce()
  })

  test('the new title gets the focus, but not when the page opens', () => {
    start({ step: 'phone', session })
    expect(document.activeElement).toBe(document.body)
    act(() => goTo('password'))
    expect(document.activeElement).toBe(title())
    expect(title().textContent).toBe('Welcome back')
  })

  test('a password does not survive leaving its screen', async () => {
    const user = start({ step: 'password', session })
    await user.type(field('Password'), 'secret123')
    act(() => goTo('phone'))
    act(() => goTo('password'))
    expect(field('Password').value).toBe('')
  })

  test('the header keeps what the app puts there', () => {
    start({ step: 'phone' })
    expect(button('EN')).toBeTruthy()
  })
})

describe('answers that come after the visitor moved on', () => {
  const session = { phone: PHONE }
  const flush = () => wait(20)

  async function enterPhone(user: ReturnType<typeof start>, phone: string) {
    await user.clear(field('Mobile number'))
    await user.type(field('Mobile number'), phone)
    await user.click(button('Continue'))
  }
  async function signInWith(user: ReturnType<typeof start>, password: string) {
    await user.type(field('Password'), password)
    await user.click(button('Sign in'))
  }

  test('a code sent after leaving is remembered, so the same number goes to its screen', async () => {
    const send = hold(actions.sendCode)
    const user = start({ step: 'phone', session })
    await user.click(button('Continue'))
    await waitFor(() => expect(actions.sendCode).toHaveBeenCalledOnce())
    await user.click(button('Back'))
    await act(async () => send.resolve())
    expect(current.step).toBe('welcome')
    await user.click(button('Sign in'))
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.sendCode).toHaveBeenCalledOnce()
    expect(screen.getByText(/Resend code in/)).toBeTruthy()
  })

  test('continuing again while the code is still being sent waits for it', async () => {
    const send = hold(actions.sendCode)
    const user = start({ step: 'phone', session })
    await user.click(button('Continue'))
    await waitFor(() => expect(actions.sendCode).toHaveBeenCalledOnce())
    await user.click(button('Back'))
    await user.click(button('Sign in'))
    await user.click(button('Continue'))
    await flush()
    expect(current.step).toBe('phone')
    await act(async () => send.resolve())
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.sendCode).toHaveBeenCalledOnce()
  })

  test('a send that fails after leaving does not stop the next one', async () => {
    const send = hold(actions.sendCode)
    const user = start({ step: 'phone', session })
    await user.click(button('Continue'))
    await waitFor(() => expect(actions.sendCode).toHaveBeenCalledOnce())
    await user.click(button('Back'))
    await act(async () => send.reject(refuse('network')))
    await user.click(button('Sign in'))
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('code'))
    expect(actions.sendCode).toHaveBeenCalledTimes(2)
  })

  test('a code for a forgotten password is remembered too', async () => {
    actions.checkPhone.mockResolvedValue('registered')
    const send = hold(actions.sendCode)
    const user = start({ step: 'password', session })
    await user.click(button('Forgot password?'))
    await user.click(button('Change number'))
    await act(async () => send.resolve())
    expect(current.step).toBe('phone')
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('password'))
    await user.click(button('Forgot password?'))
    await waitFor(() => expect(current.step).toBe('forgot'))
    expect(actions.sendCode).toHaveBeenCalledOnce()
  })

  test('a new code for the old number never replaces the number chosen since', async () => {
    const resend = hold(actions.sendCode)
    const user = start({ step: 'code', session: { phone: PHONE, codeSentAt: secondsAgo(60) } })
    await user.click(button('Send a new code'))
    await user.click(button('Back'))
    actions.checkPhone.mockResolvedValue('registered')
    await enterPhone(user, '1112345678')
    await waitFor(() => expect(current.step).toBe('password'))
    await act(async () => resend.resolve())
    expect(current.session.phone).toBe(OTHER_PHONE)
    await signInWith(user, 'secret123')
    await waitFor(() => expect(actions.signIn).toHaveBeenCalledOnce())
    expect(actions.signIn).toHaveBeenCalledWith({ phone: OTHER_PHONE, password: 'secret123' })
  })

  test('a code sent late to one number keeps the time of the code sent to another', async () => {
    const first = hold(actions.sendCode)
    const user = start({ step: 'phone', session })
    await user.click(button('Continue'))
    await waitFor(() => expect(actions.sendCode).toHaveBeenCalledOnce())
    await user.click(button('Back'))
    await user.click(button('Sign in'))
    await enterPhone(user, '1112345678')
    await waitFor(() => expect(current.step).toBe('code'))
    await act(async () => first.resolve())
    expect(current.session.phone).toBe(OTHER_PHONE)
    expect(field('Enter the code').disabled).toBe(false)
    expect(screen.getByText(/Resend code in/)).toBeTruthy()
  })

  test.each(['Back', 'Change number'])('a sign-in that works after "%s" is undone, and moves nobody', async (leave) => {
    const signIn = hold(actions.signIn)
    const user = start({ step: 'password', session })
    await signInWith(user, 'secret123')
    await user.click(button(leave))
    expect(current.step).toBe('phone')
    expect(actions.signOut).not.toHaveBeenCalled()
    await act(async () => signIn.resolve())
    await flush()
    expect(actions.signOut).toHaveBeenCalledOnce()
    expect(onAuthenticated).not.toHaveBeenCalled()
    expect(current.step).toBe('phone')
  })

  test('a sign-in that fails after leaving changes nothing', async () => {
    const signIn = hold(actions.signIn)
    const user = start({ step: 'password', session })
    await signInWith(user, 'secret123')
    await user.click(button('Back'))
    await act(async () => signIn.reject(refuse('wrong_password')))
    await flush()
    expect(actions.signOut).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('undoing it cannot touch the session of the next number', async () => {
    actions.checkPhone.mockResolvedValue('registered')
    const order: string[] = []
    const signIn = hold(actions.signIn)
    const signOut = hold(actions.signOut)
    const user = start({ step: 'password', session })
    await signInWith(user, 'first-password')
    await user.click(button('Change number'))
    await enterPhone(user, '1112345678')
    await waitFor(() => expect(current.step).toBe('password'))
    actions.signIn.mockImplementation(async ({ phone }) => void order.push(phone))
    await signInWith(user, 'second-password')
    await flush()
    // The second sign-in waits for the first one, and for its sign-out.
    expect(actions.signIn).toHaveBeenCalledOnce()
    await act(async () => signIn.resolve())
    await flush()
    expect(actions.signIn).toHaveBeenCalledOnce()
    order.push('signed out')
    await act(async () => signOut.resolve())
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    expect(order).toEqual(['signed out', OTHER_PHONE])
    expect(actions.signOut).toHaveBeenCalledOnce()
  })

  test('a right code after leaving is undone too', async () => {
    const verify = hold(actions.verifyCode)
    const user = start({ step: 'code', session: { phone: PHONE, codeSentAt: NOW } })
    await user.type(field('Enter the code'), '123456{Enter}')
    await user.click(button('Back'))
    await act(async () => verify.resolve())
    await flush()
    expect(actions.signOut).toHaveBeenCalledOnce()
    expect(onVerified).not.toHaveBeenCalled()
    expect(current.step).toBe('phone')
  })

  test.each(['Back', 'Change number'])('"%s" closes a session whose account did not load', async (leave) => {
    onAuthenticated.mockRejectedValueOnce(refuse('network'))
    const user = start({ step: 'password', session })
    await signInWith(user, 'secret123')
    await screen.findByRole('alert')
    await user.click(button(leave))
    await waitFor(() => expect(current.step).toBe('phone'))
    expect(actions.signOut).toHaveBeenCalledOnce()
  })

  test('so does the back button of the browser', async () => {
    onAuthenticated.mockRejectedValueOnce(refuse('network'))
    const user = start({ step: 'password', session })
    await signInWith(user, 'secret123')
    await screen.findByRole('alert')
    act(() => goTo('phone'))
    await flush()
    expect(actions.signOut).toHaveBeenCalledOnce()
  })

  test('but not a step that needs the session', async () => {
    onVerified.mockRejectedValueOnce(refuse('network'))
    const user = start({ step: 'forgot', session: { phone: PHONE, codeSentAt: NOW } })
    await user.type(field('Enter the code'), '123456{Enter}')
    await screen.findByRole('alert')
    // The app loaded the account by itself.
    act(() => goTo('new-password'))
    await flush()
    expect(actions.signOut).not.toHaveBeenCalled()
  })

  test('leaving while the password is saved registers nobody', async () => {
    const save = hold(actions.setPassword)
    const user = start({ step: 'profile', session })
    await user.type(field('Your name'), 'Sara')
    await user.type(field('Password'), 'secret123')
    await user.click(button('Create account'))
    await user.click(button('Back'))
    // Back does not wait for the save, which may never end.
    await waitFor(() => expect(current.step).toBe('phone'))
    expect(actions.signOut).toHaveBeenCalledOnce()
    await act(async () => save.resolve())
    await flush()
    expect(actions.completeRegistration).not.toHaveBeenCalled()
    expect(onAuthenticated).not.toHaveBeenCalled()
  })

  test('so does a form that was replaced, because the session may be somebody else\'s by then', async () => {
    const save = hold(actions.setPassword)
    const user = start({ step: 'profile', session })
    await user.type(field('Your name'), 'Sara')
    await user.type(field('Password'), 'secret123')
    await user.click(button('Create account'))
    act(() => goTo('phone'))
    await act(async () => save.resolve())
    await flush()
    expect(actions.completeRegistration).not.toHaveBeenCalled()
    expect(onAuthenticated).not.toHaveBeenCalled()
  })

  test('leaving while the account is saved opens nothing', async () => {
    const save = hold(actions.completeRegistration)
    const user = start({ step: 'profile', session })
    await user.type(field('Your name'), 'Sara')
    await user.type(field('Password'), 'secret123')
    await user.click(button('Create account'))
    await waitFor(() => expect(actions.completeRegistration).toHaveBeenCalledOnce())
    await user.click(button('Back'))
    await act(async () => save.resolve())
    await waitFor(() => expect(current.step).toBe('phone'))
    expect(onAuthenticated).not.toHaveBeenCalled()
  })

  test('leaving while the new password is saved opens nothing', async () => {
    const save = hold(actions.setPassword)
    const user = start({ step: 'new-password', session })
    await user.type(field('New password'), 'secret123{Enter}')
    await waitFor(() => expect(actions.setPassword).toHaveBeenCalledOnce())
    await user.click(button('Back'))
    await act(async () => save.resolve())
    await waitFor(() => expect(current.step).toBe('phone'))
    expect(actions.signOut).toHaveBeenCalledOnce()
    expect(onAuthenticated).not.toHaveBeenCalled()
  })
})

describe('requests that stall', () => {
  const session = { phone: PHONE }
  const LIMIT = 20_000

  async function trySignIn(user: ReturnType<typeof start>, password = 'secret123') {
    await user.clear(field('Password'))
    await user.type(field('Password'), password)
    await user.click(button('Sign in'))
  }
  async function changeTo(user: ReturnType<typeof start>, phone: string) {
    actions.checkPhone.mockResolvedValue('registered')
    await user.click(button('Change number'))
    await user.clear(field('Mobile number'))
    await user.type(field('Mobile number'), phone)
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('password'))
  }

  test('a sign-in ends as a network error after 20 seconds, and can be tried again', async () => {
    const stalled = hold(actions.signIn)
    const user = start({ step: 'password', session })
    await trySignIn(user)
    await wait(LIMIT - 2000)
    expect(screen.queryByRole('alert')).toBeNull()
    await wait(2500)
    expect(screen.getByRole('alert').textContent).toMatch(/couldn’t connect/)
    await trySignIn(user)
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    // The first one answers after all. It is the same person, signed in by the second.
    await act(async () => stalled.resolve())
    await wait(50)
    expect(actions.signOut).not.toHaveBeenCalled()
  })

  test.each(['password', 'code'] as const)('%s: an answer after that is signed out, and moves nobody', async (step) => {
    const stalled = hold(step === 'password' ? actions.signIn : actions.verifyCode)
    const user = start({ step, session: { phone: PHONE, codeSentAt: NOW } })
    if (step === 'password') await trySignIn(user)
    else await user.type(field('Enter the code'), '123456{Enter}')
    await wait(LIMIT + 500)
    expect(screen.getByRole('alert').textContent).toMatch(/couldn’t connect/)
    await act(async () => stalled.resolve())
    await wait(50)
    expect(actions.signOut).toHaveBeenCalledOnce()
    expect(onAuthenticated).not.toHaveBeenCalled()
    expect(onVerified).not.toHaveBeenCalled()
    expect(current.step).toBe(step)
  })

  test('the next number does not wait longer, and keeps its session when the first answer comes', async () => {
    const stalled = hold(actions.signIn)
    const user = start({ step: 'password', session })
    await trySignIn(user)
    await changeTo(user, '1112345678')
    await trySignIn(user)
    expect(actions.signIn).toHaveBeenCalledOnce()
    await wait(LIMIT + 500)
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    expect(actions.signIn).toHaveBeenLastCalledWith({ phone: OTHER_PHONE, password: 'secret123' })
    await act(async () => stalled.resolve())
    await wait(50)
    expect(actions.signOut).not.toHaveBeenCalled()
  })

  test('the first answer may also come while the next number is signing in', async () => {
    const stalled = hold(actions.signIn)
    const user = start({ step: 'password', session })
    await trySignIn(user)
    await wait(LIMIT + 500)
    await changeTo(user, '1112345678')
    const next = hold(actions.signIn)
    await trySignIn(user)
    await act(async () => stalled.resolve())
    await wait(50)
    await act(async () => next.resolve())
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
    await wait(50)
    expect(actions.signOut).not.toHaveBeenCalled()
  })

  test('a late answer is signed out even if another number came and went', async () => {
    const stalled = hold(actions.signIn)
    const user = start({ step: 'password', session })
    await trySignIn(user)
    await wait(LIMIT + 500)
    await changeTo(user, '1112345678')
    onAuthenticated.mockRejectedValueOnce(refuse('network'))
    await trySignIn(user)
    await screen.findByRole('alert')
    await user.click(button('Back'))
    await waitFor(() => expect(current.step).toBe('phone'))
    expect(actions.signOut).toHaveBeenCalledOnce()
    await act(async () => stalled.resolve())
    await wait(50)
    expect(actions.signOut).toHaveBeenCalledTimes(2)
  })

  test.each(['profile', 'new-password'] as const)('%s: back works at once while the save stalls', async (step) => {
    hold(actions.setPassword)
    const user = start({ step, session })
    if (step === 'profile') await user.type(field('Your name'), 'Sara')
    await user.type(field(step === 'profile' ? 'Password' : 'New password'), 'secret123{Enter}')
    await waitFor(() => expect(actions.setPassword).toHaveBeenCalledOnce())
    await user.click(button('Back'))
    await wait(50)
    expect(current.step).toBe('phone')
    expect(actions.signOut).toHaveBeenCalledOnce()
    // Nor does whoever comes next.
    actions.checkPhone.mockResolvedValue('registered')
    await user.click(button('Continue'))
    await waitFor(() => expect(current.step).toBe('password'))
    await trySignIn(user)
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
  })

  test('a save ends as a network error too, and can be tried again', async () => {
    hold(actions.completeRegistration)
    const user = start({ step: 'profile', session })
    await user.type(field('Your name'), 'Sara')
    await user.type(field('Password'), 'secret123{Enter}')
    await waitFor(() => expect(actions.completeRegistration).toHaveBeenCalledOnce())
    await wait(LIMIT + 500)
    expect(screen.getByRole('alert').textContent).toMatch(/couldn’t connect/)
    await user.click(button('Create account'))
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledOnce())
  })
})

describe('for phones and password managers', () => {
  test.each([
    ['phone', 'Mobile number', 'tel-national'],
    ['password', 'Password', 'current-password'],
    ['code', 'Enter the code', 'one-time-code'],
    ['profile', 'Your name', 'name'],
    ['profile', 'Password', 'new-password'],
    ['new-password', 'New password', 'new-password'],
  ] as const)('%s: %s is %s', (step, label, autocomplete) => {
    start({ step, session: { phone: PHONE, codeSentAt: NOW } })
    expect(field(label).getAttribute('autocomplete')).toBe(autocomplete)
  })

  test.each(['password', 'profile', 'new-password'] as const)('%s says whose password it is', (step) => {
    start({ step, session: { phone: PHONE } })
    const username = document.querySelector<HTMLInputElement>('input[autocomplete="username"]')
    expect(username?.value).toBe(PHONE)
  })

  // Before React starts, the browser submits the form itself, and a GET would put it all in the URL.
  test.each(['phone', 'password', 'code', 'profile', 'new-password'] as const)('%s never submits into the URL', (step) => {
    start({ step, session: { phone: PHONE, codeSentAt: NOW } })
    expect(document.querySelector('form')?.method).toBe('post')
  })
})
