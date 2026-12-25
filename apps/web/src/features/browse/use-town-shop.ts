import { centerStoresQuery, type LaffaClient, type Section, sectionsQuery } from '@laffa/api'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { queryOptions, useQuery } from '@tanstack/react-query'

import { usePlace } from '../place/use-place'

/** The sections change rarely. */
export const shopSectionsQuery = (client: LaffaClient) => queryOptions({ ...sectionsQuery(client), staleTime: 60_000 })

/** What the pages of a town are made of: its stores, and the section of each. */
export function useTownShop() {
  const client = usePublicClient()
  const { center } = usePlace()
  // Every page that uses it waits for the town first.
  const stores = useQuery({ ...centerStoresQuery(client, center?.id ?? 0), enabled: center !== null })
  const sections = useQuery(shopSectionsQuery(client))
  const byId = new Map<number, Section>(sections.data?.map((section) => [section.id, section]))
  const failed = [stores, sections].find(({ isError, data }) => isError && !data)
  return {
    stores: stores.data,
    sections: sections.data,
    sectionOf: (store: { sectionId: number }) => byId.get(store.sectionId),
    failure: failed && { error: failed.error, isRetrying: failed.isFetching, onRetry: () => void failed.refetch() },
  }
}

export const isShown = (section: Section) => section.kind === 'products' && section.isActive
