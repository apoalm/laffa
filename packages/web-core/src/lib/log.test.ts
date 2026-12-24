import { AppError } from '@laffa/shared'
import { describe, expect, it } from 'vitest'

import { errorCodes, stackFrames } from './log'

const secret = '+201012345678'

describe('errorCodes', () => {
  it('names each error of the cause chain with its codes, without messages', () => {
    const cause = Object.assign(new TypeError(secret), { code: 'PGRST116', status: 406 })
    expect(errorCodes(new AppError('unknown', { cause }))).toBe('AppError unknown < TypeError PGRST116 406')
  })

  it('says so when something other than an error was thrown', () => {
    expect(errorCodes(secret)).toBe('string')
    expect(errorCodes(null)).toBe('null')
  })
})

describe('stackFrames', () => {
  it('keeps the frames only, even if the message looks like one', () => {
    const frames = stackFrames(new Error(`${secret}\n    at ${secret}`))
    expect(frames).toMatch(/^\s+at .*log\.test\.ts/)
    expect(frames).not.toContain(secret)
    expect(stackFrames('text')).toBe('')
  })
})
