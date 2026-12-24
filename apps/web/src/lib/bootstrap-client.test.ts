import type { SessionProfile } from '@laffa/shared'
import { onlineManager, type QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Bootstrap } from './bootstrap'
import { bootstrapQuery, changeCachedLocale, recoverBootstrap, refreshBootstrap } from './bootstrap-client'
import { createQueryClient } from './query-client'

const getBootstrap = vi.hoisted(() => vi.fn<() => Promise<Bootstrap>>())
vi.mock('./bootstrap.functions', () => ({ getBootstrap }))

const profile = { id: 'user-1', fullName: 'سارة' } as SessionProfile
const complete: Bootstrap = { locale: 'ar', supportPhone: '19000', profile, incomplete: false }
const failed: Bootstrap = { locale: 'ar', supportPhone: null, profile: null, incomplete: true }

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
  queryClient = createQueryClient()
  getBootstrap.mockReset()
})
afterEach(() => {
  onlineManager.setOnline(true)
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

  it('says that nothing changed for a visitor who really is a guest', async () => {
    start(failed)
    getBootstrap.mockResolvedValue({ ...failed, incomplete: false })
    await expect(recoverBootstrap(queryClient)).resolves.toBe(false)
    expect(cached()?.incomplete).toBe(false)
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

  it('does not undo a language chosen while it was asking', async () => {
    start(failed)
    const answer = holdNextAnswer()
    const recovery = recoverBootstrap(queryClient)
    await changeCachedLocale(queryClient, 'en')
    answer(complete)
    await expect(recovery).resolves.toBe(false)
    expect(cached()).toEqual({ ...failed, locale: 'en' })
  })
})

describe('refreshBootstrap', () => {
  it('replaces the page data, and drops an older answer that comes late', async () => {
    start(failed)
    const lateAnswer = holdNextAnswer()
    const recovery = recoverBootstrap(queryClient)
    getBootstrap.mockResolvedValueOnce({ ...complete, profile: null })
    await refreshBootstrap(queryClient)
    lateAnswer(complete)
    await recovery
    expect(cached()?.profile).toBeNull()
  })

  it('rejects without a connection instead of waiting for one', async () => {
    onlineManager.setOnline(false)
    getBootstrap.mockRejectedValue(new TypeError('fetch failed'))
    await expect(refreshBootstrap(queryClient)).rejects.toThrow('fetch failed')
  })
})
