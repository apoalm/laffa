import { AppError } from '@laffa/shared'
import type { FetchQueryOptions, QueryClient, QueryKey } from '@tanstack/react-query'

/** The account may not work any more. */
export const isRefused = (error: unknown) => error instanceof AppError && error.code === 'not_allowed'

/** Something as it is now, whatever was read before. Throws if nobody could be asked, which says nothing about it. */
export const readNow = <T, Key extends QueryKey>(queryClient: QueryClient, query: FetchQueryOptions<T, Error, T, Key>): Promise<T> =>
  queryClient.fetchQuery({ ...query, staleTime: 0, retry: false })
