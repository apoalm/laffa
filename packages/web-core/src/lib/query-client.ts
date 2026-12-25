import { QueryClient } from '@tanstack/react-query'

import type { Site } from '../site'
import { provideBootstrap } from './bootstrap-client'

export function createQueryClient({ getBootstrap }: Pick<Site, 'getBootstrap'>) {
  const queryClient = new QueryClient({
    defaultOptions: {
      // By default TanStack Query waits for a connection without a word. A press must answer now.
      // supabase-js already sends a read again, three times over 7 seconds. More would only hide the problem.
      queries: { networkMode: 'always', retry: false },
      mutations: { networkMode: 'always' },
    },
  })
  provideBootstrap(queryClient, getBootstrap)
  return queryClient
}
