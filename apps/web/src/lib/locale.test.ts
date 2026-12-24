import { AppError } from '@laffa/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { saveLocale } from './locale'

const log = vi.spyOn(console, 'error')
beforeEach(() => {
  log.mockReset()
})

describe('saveLocale', () => {
  it('keeps the choice in the cookie and in the profile', async () => {
    const writeCookie = vi.fn()
    const updateProfile = vi.fn().mockResolvedValue(undefined)
    await saveLocale('en', { writeCookie, updateProfile })
    expect(writeCookie).toHaveBeenCalledExactlyOnceWith('en')
    expect(updateProfile).toHaveBeenCalledExactlyOnceWith('en', expect.any(AbortSignal))
    expect(log).not.toHaveBeenCalled()
  })

  it('keeps the cookie when the profile update fails', async () => {
    const writeCookie = vi.fn()
    const updateProfile = () => Promise.reject(new AppError('network'))
    await expect(saveLocale('en', { writeCookie, updateProfile })).resolves.toBeUndefined()
    expect(writeCookie).toHaveBeenCalledOnce()
    expect(log.mock.lastCall?.join(' ')).toMatch(/network/)
  })

  it('does not keep the visitor waiting for a slow profile update', async () => {
    const updateProfile = () => new Promise<never>(() => {})
    await expect(saveLocale('ar', { writeCookie: vi.fn(), updateProfile }, 20)).resolves.toBeUndefined()
    expect(log.mock.lastCall?.join(' ')).toMatch(/timeout/)
  })
})
