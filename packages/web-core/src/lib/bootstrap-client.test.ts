import type { SessionProfile } from '@laffa/shared'
import { onlineManager, type QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Bootstrap } from './bootstrap'
import { bootstrapQuery, changeCachedLocale, forgetProfile, recoverBootstrap, refreshBootstrap } from './bootstrap-client'
import { createQueryClient } from './query-client'

const getBootstrap = vi.fn<(options: { signal: AbortSignal }) => Promise<Bootstrap>>()

const profile = { id: 'user-1', fullName: 'سارة' } as SessionProfile
const complete: Bootstrap = { locale: 'ar', supportPhone: '19000', profile, settingsKnown: true, profileKnown: true }
const guest: Bootstrap = { ...complete, profile: null }
const failed: Bootstrap = { locale: 'ar', supportPhone: null, profile: null, settingsKnown: false, profileKnown: false }

let queryClient: QueryClient
const cached = () => queryClient.getQueryData(bootstrapQuery.queryKey)
const start = (value: Bootstrap) => queryClient.setQueryData(bootstrapQuery.queryKey, value)

/** Answers the next request only when told to. */
function holdNextAnswer() {
  let answer!: (value: Bootstrap) => void
  getBootstrap.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  return answer
}

beforeEach(() => {
  queryClient = createQueryClient({ getBootstrap })
  getBootstrap.mockReset()
})
afterEach(() => {
  onlineManager.setOnline(true)
})

describe('a request that never gets an answer', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** Fails when it is stopped, as a real request does. */
  const neverAnswer = () =>
    getBootstrap.mockImplementationOnce(
      ({ signal }) =>
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))),
    )

  it('ends after 12 seconds as an account that is not known yet, and a later refresh runs', async () => {
    start(guest)
    neverAnswer()
    const settled = vi.fn()
    const refresh = refreshBootstrap(queryClient)
    void refresh.then(settled)
    await vi.advanceTimersByTimeAsync(11_900)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(settled).toHaveBeenCalledExactlyOnceWith({ ...guest, profileKnown: false })
    expect(getBootstrap.mock.lastCall?.[0].signal.aborted).toBe(true)

    getBootstrap.mockResolvedValue(complete)
    await expect(refreshBootstrap(queryClient)).resolves.toEqual(complete)
  })

  it('does not hold up the recovery for longer either', async () => {
    start(failed)
    neverAnswer()
    const settled = vi.fn()
    void recoverBootstrap(queryClient).then(settled)
    await vi.advanceTimersByTimeAsync(12_100)
    expect(settled).toHaveBeenCalledExactlyOnceWith(false)
    expect(cached()).toEqual(failed)
  })
})

describe('recoverBootstrap', () => {
  it('does nothing when the page data is complete or missing', async () => {
    await expect(recoverBootstrap(queryClient)).resolves.toBe(false)
    start(complete)
    await expect(recoverBootstrap(queryClient)).resolves.toBe(false)
    expect(getBootstrap).not.toHaveBeenCalled()
  })

  it('brings back what the outage hid, and says that the page must change', async () => {
    start(failed)
    getBootstrap.mockResolvedValue(complete)
    await expect(recoverBootstrap(queryClient)).resolves.toBe(true)
    expect(cached()).toEqual(complete)
    await recoverBootstrap(queryClient)
    expect(getBootstrap).toHaveBeenCalledOnce()
  })

  it('says so when a visitor turns out to be a guest, and not when only the settings came', async () => {
    const settled = { ...failed, settingsKnown: true, profileKnown: true }
    start(failed)
    getBootstrap.mockResolvedValue(settled)
    await expect(recoverBootstrap(queryClient)).resolves.toBe(true)
    start({ ...failed, profileKnown: true })
    await expect(recoverBootstrap(queryClient)).resolves.toBe(false)
    expect(cached()).toEqual(settled)
  })

  it('asks once per call, and again later, while the outage lasts', async () => {
    start({ ...failed, profile })
    getBootstrap.mockResolvedValueOnce(failed).mockRejectedValueOnce(new TypeError('fetch failed'))
    await expect(recoverBootstrap(queryClient)).resolves.toBe(false)
    expect(getBootstrap).toHaveBeenCalledTimes(1)
    await expect(recoverBootstrap(queryClient)).resolves.toBe(false)
    expect(getBootstrap).toHaveBeenCalledTimes(2)
    expect(cached()).toEqual({ ...failed, profile })
  })

  it('shares one request between calls made at the same time', async () => {
    start(failed)
    const answer = holdNextAnswer()
    const calls = [recoverBootstrap(queryClient), recoverBootstrap(queryClient)]
    answer(complete)
    await Promise.all(calls)
    expect(getBootstrap).toHaveBeenCalledOnce()
  })

  it('keeps a language chosen while it was asking, and still brings the rest', async () => {
    start(failed)
    const answer = holdNextAnswer()
    const recovery = recoverBootstrap(queryClient)
    changeCachedLocale(queryClient, 'en')
    answer(complete)
    await expect(recovery).resolves.toBe(true)
    expect(cached()).toEqual({ ...complete, locale: 'en' })
  })
})

describe('refreshBootstrap', () => {
  it('replaces the guest from before the sign-in, and returns the new page data', async () => {
    start(guest)
    getBootstrap.mockResolvedValue(complete)
    await expect(refreshBootstrap(queryClient)).resolves.toEqual(complete)
    expect(cached()).toEqual(complete)
  })

  it('survives a language change, which wins over its answer', async () => {
    start(guest)
    const answer = holdNextAnswer()
    const refresh = refreshBootstrap(queryClient)
    await vi.waitFor(() => expect(getBootstrap).toHaveBeenCalledOnce())
    changeCachedLocale(queryClient, 'en')
    answer(complete)
    await expect(refresh).resolves.toEqual({ ...complete, locale: 'en' })
    expect(cached()).toEqual({ ...complete, locale: 'en' })
  })

  it.each([
    ['is incomplete', () => getBootstrap.mockResolvedValue(failed)],
    ['fails', () => getBootstrap.mockRejectedValue(new TypeError('fetch failed'))],
    [
      'finds no connection',
      () => {
        onlineManager.setOnline(false)
        getBootstrap.mockRejectedValue(new TypeError('fetch failed'))
      },
    ],
  ])('keeps what is known when its answer %s, and leaves the rest to the recovery', async (_, prepare) => {
    prepare()
    for (const known of [guest, complete]) {
      start(known)
      await expect(refreshBootstrap(queryClient)).resolves.toEqual({ ...known, profileKnown: false })
    }
    getBootstrap.mockReset()
    getBootstrap.mockResolvedValue(complete)
    await recoverBootstrap(queryClient)
    expect(cached()).toEqual(complete)
  })

  it('aborts an older request, whose late incomplete answer changes nothing', async () => {
    start(failed)
    const lateAnswer = holdNextAnswer()
    const recovery = recoverBootstrap(queryClient)
    await vi.waitFor(() => expect(getBootstrap).toHaveBeenCalledOnce())
    getBootstrap.mockResolvedValueOnce(complete)
    await refreshBootstrap(queryClient)
    expect(getBootstrap.mock.calls[0]?.[0].signal.aborted).toBe(true)
    lateAnswer(failed)
    await expect(recovery).resolves.toBe(false)
    expect(cached()).toEqual(complete)
  })
})

describe('forgetProfile', () => {
  it.each([false, true])('forgets everything the last account had loaded (someone else: %s)', (someoneElse) => {
    start(complete)
    queryClient.setQueryData(['partners', 'waiting'], [{ fullName: 'سارة' }])
    forgetProfile(queryClient, someoneElse)
    expect(queryClient.getQueryData(['partners', 'waiting'])).toBeUndefined()
    expect(cached()).toEqual({ ...guest, profileKnown: !someoneElse })
  })
})
