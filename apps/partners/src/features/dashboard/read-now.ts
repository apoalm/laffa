import { AppError } from '@laffa/shared'
import type { FetchQueryOptions, QueryClient, QueryKey } from '@tanstack/react-query'

/** The account may not work any more. */
export const isRefused = (error: unknown) => error instanceof AppError && error.code === 'not_allowed'

/** Neither an order nor a request that is with somebody else is found. */
export const isGone = (error: unknown) => error instanceof AppError && (error.code === 'order_not_found' || error.code === 'request_not_found')

/** An order or a request as it is now, or null if it is not with whoever asks. Throws if nobody could be asked, which says nothing about it. */
export async function readNow<T, Key extends QueryKey>(queryClient: QueryClient, query: FetchQueryOptions<T, Error, T, Key>): Promise<T | null> {
  try {
    return await queryClient.fetchQuery({ ...query, staleTime: 0, retry: false })
  } catch (error) {
    if (isGone(error)) return null
    throw error
  }
}
