import { QueryClient } from '@tanstack/react-query'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // By default TanStack Query waits for a connection without a word. A press must answer now.
      queries: { networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  })
}
