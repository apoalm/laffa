import { AppError, type AppErrorCode } from '@laffa/shared'
import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthWeakPasswordError,
  createClient,
} from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { createAuthActions } from './auth'
import { type LaffaClient, toAppError } from './client'
import { createFakeClient } from './fake-client'

const phone = '+201012345678'

const authError = (code: string, status = 400) => new AuthApiError('refused', status, code)
const databaseError = (message: string) => ({ code: 'P0001', message, details: null, hint: null })

async function expectCode(promise: Promise<unknown>, code: AppErrorCode, cause?: unknown) {
  const error = await promise.then(
    () => expect.fail('expected a rejection'),
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(AppError)
  expect(error).toMatchObject({ code })
  if (cause !== undefined) expect((error as AppError).cause).toBe(cause)
}

describe('toAppError', () => {
  it.each([
    [authError('invalid_credentials'), 'wrong_password'],
    [authError('over_sms_send_rate_limit', 429), 'too_many_codes'],
    [authError('over_request_rate_limit', 429), 'too_many_requests'],
    [authError('sms_send_failed', 422), 'sms_failed'],
    [new AuthRetryableFetchError('fetch failed', 0), 'network'],
    [new TypeError('fetch failed'), 'network'],
    [databaseError('invite_code_not_found'), 'invite_code_not_found'],
    [databaseError('profile_not_found'), 'unknown'],
    [{ code: '42501', message: 'invalid_phone' }, 'unknown'],
    [new AuthWeakPasswordError('weak', 422, ['length']), 'weak_password'],
    [new AuthSessionMissingError(), 'not_authenticated'],
    [authError('refresh_token_not_found'), 'not_authenticated'],
    [authError('refresh_token_already_used'), 'not_authenticated'],
    [authError('session_expired'), 'not_authenticated'],
    [authError('session_not_found', 403), 'not_authenticated'],
    [authError('bad_jwt', 403), 'not_authenticated'],
    [authError('invalid_jwt', 400), 'not_authenticated'],
    [authError('no_authorization', 401), 'not_authenticated'],
    [authError('user_not_found', 403), 'not_authenticated'],
    [authError('user_banned', 403), 'not_authenticated'],
    [new TypeError('Failed to fetch'), 'network'],
    [new TypeError('NetworkError when attempting to fetch resource.'), 'network'],
    [new TypeError('Load failed'), 'network'],
    [new TypeError('Network request failed'), 'network'],
    [new TypeError("Cannot read properties of undefined (reading 'phone')"), 'unknown'],
    [new TypeError('client.auth.verifyOtp is not a function'), 'unknown'],
    [authError('toString'), 'unknown'],
    [new Error('boom'), 'unknown'],
    [null, 'unknown'],
    ['network', 'unknown'],
  ])('maps %o to %s and keeps it as the cause', (error, code) => {
    const result = toAppError(error)

    expect(result).toBeInstanceOf(AppError)
    expect(result.code).toBe(code)
    expect(result.cause).toBe(error)
  })

  it('returns an AppError as it is', () => {
    const error = new AppError('name_invalid')

    expect(toAppError(error)).toBe(error)
  })
})

describe('checkPhone', () => {
  it.each([
    [200, 'registered'],
    [202, 'new'],
  ])('reads http status %i as %s', async (status, expected) => {
    const { client, rpc } = createFakeClient()
    rpc.mockResolvedValue({ data: null, error: null, status })

    await expect(createAuthActions(client).checkPhone(phone)).resolves.toBe(expected)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('phone_status', { p_phone: phone })
  })

  it.each([201, 204])('rejects http status %i', async (status) => {
    const { client, rpc } = createFakeClient()
    rpc.mockResolvedValue({ data: null, error: null, status })

    await expectCode(createAuthActions(client).checkPhone(phone), 'unknown')
  })

  it('maps the database error', async () => {
    const { client, rpc } = createFakeClient()
    const error = databaseError('too_many_requests')
    rpc.mockResolvedValue({ data: null, error, status: 400 })

    await expectCode(createAuthActions(client).checkPhone(phone), 'too_many_requests', error)
  })

  it('maps a request that never got an answer to network', async () => {
    const { client, rpc } = createFakeClient()
    const error = { code: '', message: 'TypeError: fetch failed' }
    rpc.mockResolvedValue({ data: null, error, status: 0 })

    await expectCode(createAuthActions(client).checkPhone(phone), 'network', error)
  })

  it('maps a thrown failure', async () => {
    const { client, rpc } = createFakeClient()
    const error = new TypeError('Network request failed')
    rpc.mockRejectedValue(error)

    await expectCode(createAuthActions(client).checkPhone(phone), 'network', error)
  })
})

// The answers of rpc calls carry the HTTP status next to the error.
describe('a failed database request', () => {
  it.each([
    // Without a session supabase-js sends the anon key, so these mean nobody is signed in.
    [401, '42501', 'not_authenticated'],
    [401, 'PGRST301', 'not_authenticated'],
    [401, 'PGRST303', 'not_authenticated'],
    // A signed in user who is not allowed to do it.
    [403, '42501', 'unknown'],
    [500, 'XX000', 'network'],
    [503, '', 'network'],
  ])('with http status %i and code %s is %s', async (status, code, expected) => {
    const { client, rpc } = createFakeClient()
    const error = { code, message: 'refused' }
    rpc.mockResolvedValue({ data: null, error, status })

    await expectCode(createAuthActions(client).checkPhone(phone), expected as AppErrorCode, error)
  })
})

describe('a database error code', () => {
  it.each([401, 500])('wins over http status %i', async (status) => {
    const { client, rpc } = createFakeClient()
    const error = databaseError('invite_code_not_found')
    rpc.mockResolvedValue({ data: null, error, status })

    await expectCode(createAuthActions(client).checkPhone(phone), 'invite_code_not_found', error)
  })
})

describe('sendCode', () => {
  it.each([true, false])('asks for an sms, with createUser %s', async (createUser) => {
    const { client, auth } = createFakeClient()

    await createAuthActions(client).sendCode(phone, { createUser })

    expect(auth.signInWithOtp).toHaveBeenCalledExactlyOnceWith({
      phone,
      options: { channel: 'sms', shouldCreateUser: createUser },
    })
  })

  it('maps the send limit', async () => {
    const { client, auth } = createFakeClient()
    auth.signInWithOtp.mockResolvedValue({ error: authError('over_sms_send_rate_limit', 429) })

    await expectCode(
      createAuthActions(client).sendCode(phone, { createUser: true }),
      'too_many_codes',
    )
  })
})

describe('verifyCode', () => {
  const sentAt = 1_000_000
  const input = { phone, code: '123456', sentAt }

  it('verifies an sms code', async () => {
    const { client, auth } = createFakeClient()

    await createAuthActions(client).verifyCode(input)

    expect(auth.verifyOtp).toHaveBeenCalledExactlyOnceWith({ phone, token: '123456', type: 'sms' })
  })

  // Supabase answers otp_expired both for a wrong code and for an old one.
  it.each([
    [0, 'code_invalid'],
    [299_999, 'code_invalid'],
    [300_000, 'code_expired'],
    [900_000, 'code_expired'],
  ] as const)('%i ms after sending, a refused code is %s', async (elapsed, code) => {
    const { client, auth } = createFakeClient()
    const error = authError('otp_expired', 403)
    auth.verifyOtp.mockResolvedValue({ error })
    const actions = createAuthActions(client, () => sentAt + elapsed)

    await expectCode(actions.verifyCode(input), code, error)
  })

  it('uses the clock of the device by default', async () => {
    const { client, auth } = createFakeClient()
    auth.verifyOtp.mockResolvedValue({ error: authError('otp_expired', 403) })

    await expectCode(
      createAuthActions(client).verifyCode({ ...input, sentAt: Date.now() }),
      'code_invalid',
    )
  })

  it('maps other failures as usual', async () => {
    const { client, auth } = createFakeClient()
    auth.verifyOtp.mockResolvedValue({ error: new AuthRetryableFetchError('fetch failed', 0) })

    await expectCode(createAuthActions(client).verifyCode(input), 'network')
  })
})

describe('signIn', () => {
  const input = { phone, password: 'secret-password' }

  it('signs in with the phone and password', async () => {
    const { client, auth } = createFakeClient()

    await createAuthActions(client).signIn(input)

    expect(auth.signInWithPassword).toHaveBeenCalledExactlyOnceWith(input)
  })

  it('maps a wrong password', async () => {
    const { client, auth } = createFakeClient()
    auth.signInWithPassword.mockResolvedValue({ error: authError('invalid_credentials') })

    await expectCode(createAuthActions(client).signIn(input), 'wrong_password')
  })
})

describe('setPassword', () => {
  it('updates the password of the current user', async () => {
    const { client, auth } = createFakeClient()

    await createAuthActions(client).setPassword({ userId: 'user-1', password: 'secret-password' })

    expect(auth.updateUser).toHaveBeenCalledExactlyOnceWith({ password: 'secret-password' })
  })

  // A retry after a later step failed, such as a wrong invite code, sends the saved password again.
  it('succeeds when the password is already the saved one', async () => {
    const { client, auth } = createFakeClient()
    auth.updateUser.mockResolvedValue({ error: authError('same_password', 422) })

    await expect(createAuthActions(client).setPassword({ userId: 'user-1', password: 'secret-password' })).resolves.toBeUndefined()
  })

  it('rejects other failures', async () => {
    const { client, auth } = createFakeClient()
    auth.updateUser.mockResolvedValue({ error: authError('over_request_rate_limit', 429) })

    await expectCode(
      createAuthActions(client).setPassword({ userId: 'user-1', password: 'secret-password' }),
      'too_many_requests',
    )
  })
})

describe('completeRegistration', () => {
  const input = { userId: 'user-1', fullName: 'Test Name', role: 'customer', locale: 'ar' } as const
  const args = { p_full_name: 'Test Name', p_role: 'customer', p_locale: 'ar' }

  it.each([undefined, ''])('sends no invite code when it is %o', async (inviteCode) => {
    const { client, rpc } = createFakeClient()

    await createAuthActions(client).completeRegistration({ ...input, inviteCode })

    expect(rpc).toHaveBeenCalledOnce()
    expect(rpc.mock.calls[0]).toStrictEqual(['complete_registration', args])
  })

  it('sends the invite code', async () => {
    const { client, rpc } = createFakeClient()

    await createAuthActions(client).completeRegistration({ ...input, inviteCode: 'ABC123' })

    expect(rpc).toHaveBeenCalledExactlyOnceWith('complete_registration', {
      ...args,
      p_invite_code: 'ABC123',
    })
  })

  // The answer to an earlier call may have been lost. The caller reloads the profile anyway.
  it('succeeds when the account is already registered', async () => {
    const { client, rpc } = createFakeClient()
    rpc.mockResolvedValue({ error: databaseError('already_registered'), status: 400 })

    await expect(createAuthActions(client).completeRegistration(input)).resolves.toBeUndefined()
  })

  it('maps the database error', async () => {
    const { client, rpc } = createFakeClient()
    rpc.mockResolvedValue({ error: databaseError('invite_code_not_found'), status: 400 })

    await expectCode(
      createAuthActions(client).completeRegistration(input),
      'invite_code_not_found',
    )
  })
})

describe('saving to an account', () => {
  const registration = { fullName: 'Test Name', role: 'customer', locale: 'ar' } as const
  const stored = (id: string | null) => ({ data: { session: id && { user: { id } } }, error: null })

  // Another tab can sign somebody else in, and the browser has one session for all tabs.
  it.each([
    ['somebody else is signed in', 'user-1', 'user-2'],
    ['nobody is signed in', 'user-1', null],
    ['the form does not know its user', null, 'user-2'],
    ['neither is known', null, null],
  ])('sends nothing when %s', async (_, userId, signedIn) => {
    const { client, auth, rpc } = createFakeClient()
    auth.getSession.mockResolvedValue(stored(signedIn))
    const actions = createAuthActions(client)

    await expectCode(actions.setPassword({ userId, password: 'secret-password' }), 'not_authenticated')
    await expectCode(actions.completeRegistration({ userId, ...registration }), 'not_authenticated')
    expect(auth.updateUser).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('says why the session could not be read', async () => {
    const { client, auth } = createFakeClient()
    auth.getSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError('fetch failed', 0) })
    await expectCode(createAuthActions(client).setPassword({ userId: 'user-1', password: 'secret-password' }), 'network')
    expect(auth.updateUser).not.toHaveBeenCalled()
  })
})

describe('signOut', () => {
  it('signs out this device only', async () => {
    const { client, auth } = createFakeClient()

    await createAuthActions(client).signOut()

    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
  })

  it('maps a failure', async () => {
    const { client, auth } = createFakeClient()
    auth.signOut.mockResolvedValue({ error: new AuthRetryableFetchError('fetch failed', 0) })

    await expectCode(createAuthActions(client).signOut(), 'network')
  })
})

// A runtime global that this package's types leave out, as it has no web APIs.
declare const Response: new (body: string, init: { status: number }) => unknown

// The fake above assumes how supabase-js reports things, so these run the real client.
describe('with the installed supabase-js', () => {
  const realClient = (fetch: (...request: unknown[]) => Promise<unknown>): LaffaClient =>
    createClient('http://localhost:1', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetch as never },
    })
  const offline = () => Promise.reject(new TypeError('fetch failed'))

  it('maps a failed auth request to network', async () => {
    const actions = createAuthActions(realClient(offline))

    await expectCode(actions.signIn({ phone, password: 'secret-password' }), 'network')
  })

  it('maps a failed rpc request to network', async () => {
    const actions = createAuthActions(realClient(offline))

    await expectCode(actions.checkPhone(phone), 'network')
  })

  // The HTTP status rules are for database requests. An auth result has no status beside its error.
  it.each([
    [401, 'invalid_credentials', 'wrong_password'],
    // auth-js itself reports 500 to 504 and 520 to 530 as retryable.
    [500, 'unexpected_failure', 'network'],
  ] as const)('reads an auth answer %i %s as %s', async (status, errorCode, expected) => {
    const body = JSON.stringify({ code: status, error_code: errorCode, msg: 'refused' })
    const actions = createAuthActions(
      realClient(() => Promise.resolve(new Response(body, { status }))),
    )

    await expectCode(actions.signIn({ phone, password: 'secret-password' }), expected)
  })

  it('maps a password change without a session to not_authenticated', async () => {
    const actions = createAuthActions(realClient(offline))

    await expectCode(actions.setPassword({ userId: 'user-1', password: 'secret-password' }), 'not_authenticated')
  })

  it('sends nothing to complete a registration without a session', async () => {
    const fetch = vi.fn(offline)
    const actions = createAuthActions(realClient(fetch))
    const input = { userId: 'user-1', fullName: 'Test Name', role: 'customer', locale: 'ar' } as const
    await expectCode(actions.completeRegistration(input), 'not_authenticated')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    [200, 'registered'],
    [202, 'new'],
  ])('reads phone_status http status %i as %s', async (status, expected) => {
    const actions = createAuthActions(
      realClient(() => Promise.resolve(new Response('', { status }))),
    )

    await expect(actions.checkPhone(phone)).resolves.toBe(expected)
  })
})
