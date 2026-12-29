import { describe, expect, it } from 'vitest'

import { APP_ERROR_CODES, AppError, isAppErrorCode } from './errors'

describe('AppError', () => {
  it('carries the code, the name and an optional cause', () => {
    const cause = new Error('boom')
    const error = new AppError('network', { cause })
    expect(error).toBeInstanceOf(Error)
    expect(error.code).toBe('network')
    expect(error.name).toBe('AppError')
    expect(error.cause).toBe(cause)
    expect(new AppError('unknown').cause).toBeUndefined()
  })
})

describe('isAppErrorCode', () => {
  it('accepts every listed code', () => {
    expect(APP_ERROR_CODES).toHaveLength(114)
    expect(APP_ERROR_CODES.every(isAppErrorCode)).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isAppErrorCode('same_password')).toBe(false)
    expect(isAppErrorCode(undefined)).toBe(false)
    expect(isAppErrorCode(42)).toBe(false)
  })
})
