// @vitest-environment jsdom
import type { Locale } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { Bootstrap } from '../lib/bootstrap'
import { bootstrapQuery } from '../lib/bootstrap-client'
import { createQueryClient } from '../lib/query-client'
import { useChangeLocale } from './use-change-locale'

const mocks = vi.hoisted(() => {
  const setLocale = vi.fn<(options: { data: Locale; signal: AbortSignal }) => Promise<void>>()
  return { setLocale, router: { invalidate: vi.fn(), options: { context: { site: { setLocale } } } } }
})
vi.mock('@tanstack/react-router', () => ({ useRouter: () => mocks.router }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@laffa/ui/components/toaster', () => ({ toast: { error: vi.fn() } }))

const page: Bootstrap = { locale: 'ar', supportPhone: null, profile: null, settingsKnown: true, profileKnown: true }
let queryClient: QueryClient
const locale = () => queryClient.getQueryData(bootstrapQuery.queryKey)?.locale

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  queryClient = createQueryClient({ getBootstrap: vi.fn() })
  queryClient.setQueryData(bootstrapQuery.queryKey, page)
})
afterEach(() => void vi.useRealTimers())

it('gives up after 12 seconds and says so, and the next try works', async () => {
  // Like a real request, it fails only when it is stopped.
  mocks.setLocale.mockImplementationOnce(
    ({ signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))),
  )
  const { result } = renderHook(useChangeLocale, {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
  const choose = (next: Locale, ms: number) =>
    act(async () => {
      result.current.changeLocale(next)
      await vi.advanceTimersByTimeAsync(ms)
    })

  await choose('en', 11_900)
  expect(result.current.pending).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(200))
  expect(result.current.pending).toBe(false)
  expect(toast.error).toHaveBeenCalledExactlyOnceWith('common.languageFailed')
  expect(locale()).toBe('ar')

  mocks.setLocale.mockResolvedValue()
  await choose('en', 100)
  expect(locale()).toBe('en')
  expect(result.current.pending).toBe(false)
  expect(mocks.router.invalidate).toHaveBeenCalledOnce()
})
