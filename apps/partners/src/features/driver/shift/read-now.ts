import type { driverOrderQuery } from '@laffa/api'
import { AppError } from '@laffa/shared'
import type { QueryClient } from '@tanstack/react-query'

/** The account may not drive any more. */
export const isRefused = (error: unknown) => error instanceof AppError && error.code === 'not_allowed'

/** An order as it is now, or null if it is not with the driver. Throws if nobody could be asked, which says nothing about it. */
export async function readNow(queryClient: QueryClient, query: ReturnType<typeof driverOrderQuery>) {
  try {
    return await queryClient.fetchQuery({ ...query, staleTime: 0, retry: false })
  } catch (error) {
    if (error instanceof AppError && error.code === 'order_not_found') return null
    throw error
  }
}
