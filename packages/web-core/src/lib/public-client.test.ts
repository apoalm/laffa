import { QueryClient, queryOptions } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getPublicClient, prefetchPage } from './public-client'

const config = { url: 'https://stub.test', publishableKey: 'key', cookieName: 'laffa-web-auth' }
const query = (name: string, queryFn: () => Promise<unknown>) => queryOptions({ queryKey: [name], queryFn })
const inBrowser = () => vi.stubGlobal('window', {})

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('prefetchPage', () => {
  it('has everything there before the server renders', async () => {
    const queryClient = new QueryClient()
    const done = prefetchPage(queryClient, [query('a', async () => 1), query('b', async () => 2)])
    await vi.advanceTimersByTimeAsync(0)
    await done
    expect([queryClient.getQueryData(['a']), queryClient.getQueryData(['b'])]).toEqual([1, 2])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('goes on after four seconds without what is still missing, and never fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    const slow = () => new Promise((resolve) => setTimeout(resolve, 10_000, 'late'))
    let isDone = false
    const done = prefetchPage(queryClient, [
      query('slow', slow),
      query('broken', () => Promise.reject(new Error('0101234'))),
      query('good', async () => 1),
    ]).then(() => (isDone = true))
    await vi.advanceTimersByTimeAsync(3_900)
    expect(isDone).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    await done
    // Neither a request that nobody waits for nor an error may be sent to the browser, which asks again itself.
    expect(queryClient.getQueryCache().getAll().map(({ queryKey }) => queryKey)).toEqual([['good']])
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('0101234')
  })

  it('does not hold a page back in the browser', async () => {
    inBrowser()
    const queryClient = new QueryClient()
    const done = prefetchPage(queryClient, [query('a', () => new Promise(() => {}))])
    await done
    expect(queryClient.isFetching()).toBe(1)
  })
})

describe('getPublicClient', () => {
  it('sends no session, and the server waits four seconds at most', async () => {
    const requests: RequestInit[] = []
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      requests.push(init)
      return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))))
    })
    const answer = Promise.resolve(getPublicClient(config).from('sections').select('id'))
    await vi.advanceTimersByTimeAsync(3_900)
    expect(requests[0]?.signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect((await answer).error).not.toBeNull()
    // The browser asks again. The server has no time for that.
    expect(requests).toHaveLength(1)
    expect(new Headers(requests[0]?.headers).get('authorization')).toBe('Bearer key')
  })

  it('is one client in the browser, and a new one for every visitor on the server', () => {
    expect(getPublicClient(config)).not.toBe(getPublicClient(config))
    inBrowser()
    expect(getPublicClient(config)).toBe(getPublicClient(config))
  })
})
