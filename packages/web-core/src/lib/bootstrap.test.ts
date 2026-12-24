import { AppError, type SessionProfile } from '@laffa/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type Bootstrap, loadBootstrap, mergeBootstrap } from './bootstrap'

const settings = { defaultLocale: 'ar', supportPhone: '+201000000009' } as const
const profile: SessionProfile = {
  id: 'user-1',
  role: 'customer',
  status: 'active',
  fullName: 'سارة محمد',
  phone: '+201012345678',
  locale: 'en',
  inviteCode: 'SARA2345',
}
const guest = {
  cookieLocale: null,
  getSettings: () => Promise.resolve(settings),
  getProfile: () => Promise.resolve(null),
}
const fast = { settingsMs: 20, profileMs: 20 }
const never = () => new Promise<never>(() => {})

const log = vi.spyOn(console, 'error')
beforeEach(() => {
  log.mockReset()
})

describe('loadBootstrap', () => {
  it('uses the admin default for a new visitor', async () => {
    const english = { ...settings, defaultLocale: 'en' } as const
    await expect(loadBootstrap({ ...guest, getSettings: () => Promise.resolve(english) })).resolves.toEqual({
      locale: 'en',
      supportPhone: '+201000000009',
      profile: null,
      settingsKnown: true, profileKnown: true,
    })
    expect(log).not.toHaveBeenCalled()
  })

  it('uses the profile language when there is no cookie', async () => {
    const result = await loadBootstrap({ ...guest, getProfile: () => Promise.resolve(profile) })
    expect(result).toEqual({ locale: 'en', supportPhone: '+201000000009', profile, settingsKnown: true, profileKnown: true })
  })

  it('puts the cookie before the profile, and ignores a cookie it does not know', async () => {
    const getProfile = () => Promise.resolve(profile)
    await expect(loadBootstrap({ ...guest, getProfile, cookieLocale: 'ar' })).resolves.toMatchObject({ locale: 'ar' })
    await expect(loadBootstrap({ ...guest, getProfile, cookieLocale: 'fr' })).resolves.toMatchObject({ locale: 'en' })
  })

  it('opens in Arabic when the settings fail', async () => {
    const getSettings = () => Promise.reject(new AppError('network'))
    await expect(loadBootstrap({ ...guest, getSettings })).resolves.toEqual({
      locale: 'ar',
      supportPhone: null,
      profile: null,
      settingsKnown: false,
      profileKnown: true,
    })
    expect(log).toHaveBeenCalledOnce()
    expect(log.mock.lastCall?.join(' ')).toMatch(/settings.*network/)
  })

  it('treats the visitor as a guest when the profile fails', async () => {
    const getProfile = () => Promise.reject(new AppError('unknown'))
    await expect(loadBootstrap({ ...guest, getProfile })).resolves.toEqual({
      locale: 'ar',
      supportPhone: '+201000000009',
      profile: null,
      settingsKnown: true,
      profileKnown: false,
    })
    expect(log.mock.lastCall?.join(' ')).toMatch(/profile.*unknown/)
  })

  it('survives a source that throws before it returns a promise', async () => {
    const getSettings = () => {
      throw new Error('boom')
    }
    await expect(loadBootstrap({ ...guest, getSettings })).resolves.toMatchObject({ locale: 'ar' })
  })

  it('logs the codes of the cause, and never its message', async () => {
    const cause = Object.assign(new Error('no row for +201012345678'), { code: 'PGRST116', status: 406 })
    await loadBootstrap({
      ...guest,
      getProfile: () => Promise.reject(new AppError('unknown', { cause })),
    })
    const line = log.mock.lastCall?.join(' ')
    expect(line).toContain('PGRST116')
    expect(line).toContain('406')
    expect(line).not.toContain('+201012345678')
  })

  it('stops waiting for each source at its own limit', async () => {
    const result = await loadBootstrap({ ...guest, getSettings: never, getProfile: never }, fast)
    expect(result).toEqual({ locale: 'ar', supportPhone: null, profile: null, settingsKnown: false, profileKnown: false })
    expect(log).toHaveBeenCalledTimes(2)
    expect(log.mock.calls.flat().join(' ')).toContain('timeout')
  })

  it('keeps what arrived when only the other source is slow', async () => {
    const result = await loadBootstrap(
      { ...guest, getSettings: never, getProfile: () => Promise.resolve(profile) },
      fast,
    )
    expect(result).toEqual({ locale: 'en', supportPhone: null, profile, settingsKnown: false, profileKnown: true })
  })

  it('cancels a source at its limit, and leaves one that answered alone', async () => {
    const signals: AbortSignal[] = []
    await loadBootstrap(
      {
        ...guest,
        getSettings: (signal) => {
          signals.push(signal)
          return never()
        },
        getProfile: (signal) => {
          signals.push(signal)
          return Promise.resolve(null)
        },
      },
      fast,
    )
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false])
  })

  it('waits 2 seconds for the settings and 5 for the profile by default', async () => {
    vi.useFakeTimers()
    let done = false
    void loadBootstrap({ ...guest, getSettings: never }).then(() => (done = true))
    await vi.advanceTimersByTimeAsync(1999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)

    done = false
    void loadBootstrap({ ...guest, getProfile: never }).then(() => (done = true))
    await vi.advanceTimersByTimeAsync(4999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  describe('a source that fails after its limit', () => {
    const unhandled = vi.fn()
    beforeEach(() => {
      unhandled.mockReset()
      process.on('unhandledRejection', unhandled)
    })
    afterEach(() => {
      process.off('unhandledRejection', unhandled)
    })

    it('leaves no unhandled rejection', async () => {
      const failLate = () =>
        new Promise<never>((_, reject) => setTimeout(() => reject(new AppError('network')), 40))
      await loadBootstrap({ ...guest, getSettings: failLate, getProfile: failLate }, fast)
      await new Promise((resolve) => setTimeout(resolve, 60))
      expect(unhandled).not.toHaveBeenCalled()
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })
})

describe('mergeBootstrap', () => {
  const failed: Bootstrap = { locale: 'ar', supportPhone: null, profile: null, settingsKnown: false, profileKnown: false }
  const complete: Bootstrap = { locale: 'en', supportPhone: '+201000000009', profile, settingsKnown: true, profileKnown: true }

  it('takes a complete answer as it is', () => {
    expect(mergeBootstrap(failed, complete)).toEqual(complete)
    expect(mergeBootstrap({ ...failed, profile }, { ...complete, profile: null }).profile).toBeNull()
  })

  const onlyProfile: Bootstrap = { ...failed, locale: 'en', profile, profileKnown: true }
  const onlySettings: Bootstrap = { ...failed, supportPhone: '+201000000009', settingsKnown: true }

  it('adds what a partial answer brings, and never loses what was known', () => {
    expect(mergeBootstrap(onlyProfile, onlySettings)).toEqual(complete)
    expect(mergeBootstrap(onlySettings, onlyProfile)).toEqual(complete)
    expect(mergeBootstrap(complete, failed)).toEqual(complete)
  })

  it('believes that somebody is a guest although the settings failed', () => {
    const guest = { ...failed, profileKnown: true }
    expect(mergeBootstrap({ ...onlySettings, profile }, guest)).toMatchObject({ profile: null, profileKnown: true })
  })

  it('keeps the language until everything is known, and then puts the profile before the settings', () => {
    expect(mergeBootstrap({ ...failed, locale: 'en' }, failed).locale).toBe('en')
    expect(mergeBootstrap(failed, onlyProfile).locale).toBe('ar')
    const noChoice = { ...onlyProfile, locale: 'ar', profile: { ...profile, locale: null } } as const
    expect(mergeBootstrap(noChoice, { ...onlySettings, locale: 'en' }).locale).toBe('en')
  })
})
