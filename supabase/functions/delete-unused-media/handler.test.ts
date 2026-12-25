import { describe, expect, it, vi } from 'vitest'

import { type CleanupDeps, handleCleanup } from './handler.ts'

const SECRET = 'a-long-random-secret-of-the-project'
const call = (secret?: string) =>
  new Request('https://functions.test/delete-unused-media', { method: 'POST', headers: secret ? { 'x-cleanup-secret': secret } : {} })
const file = (path: string, isPrivate = false) => ({ path, isPrivate })

function setup(overrides: Partial<CleanupDeps> = {}) {
  const deps = {
    secret: SECRET,
    take: vi.fn(async () => [file('a'), file('b', true), file('c')]),
    remove: vi.fn(async () => {}),
    finish: vi.fn(async () => {}),
    ...overrides,
  }
  return deps
}
const answer = async (response: Response) => ({ status: response.status, body: await response.json() })

describe('handleCleanup', () => {
  it('deletes what the database gives it, and says which files are gone', async () => {
    const deps = setup()
    expect(await answer(await handleCleanup(call(SECRET), deps))).toEqual({ status: 200, body: { deleted: 3, failed: 0 } })
    expect(deps.remove).toHaveBeenCalledWith(file('b', true))
    expect(deps.finish).toHaveBeenCalledWith(['a', 'b', 'c'])
  })

  it.each([['no secret', undefined], ['a wrong secret', 'another'], ['a longer secret', `${SECRET}x`]])(
    'refuses a call with %s',
    async (_, secret) => {
      const deps = setup()
      expect((await handleCleanup(call(secret), deps)).status).toBe(401)
      expect(deps.take).not.toHaveBeenCalled()
      expect(deps.remove).not.toHaveBeenCalled()
    },
  )

  it('keeps a file that bunny.net did not delete, for the next day', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const remove = vi.fn(async ({ path }: { path: string }) => {
      if (path === 'b') throw new Error('bunny.net answered 500')
    })
    const deps = setup({ remove })
    expect(await answer(await handleCleanup(call(SECRET), deps))).toEqual({ status: 200, body: { deleted: 2, failed: 1 } })
    expect(deps.finish).toHaveBeenCalledWith(['a', 'c'])
    expect(error).toHaveBeenCalledOnce()
    error.mockRestore()
  })

  it('has nothing to do on most days', async () => {
    const deps = setup({ take: vi.fn(async () => []) })
    expect(await answer(await handleCleanup(call(SECRET), deps))).toEqual({ status: 200, body: { deleted: 0, failed: 0 } })
    expect(deps.finish).not.toHaveBeenCalled()
  })
})
